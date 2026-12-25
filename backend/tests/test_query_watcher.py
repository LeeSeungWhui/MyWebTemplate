import threading
from pathlib import Path

import pytest
from watchdog.events import DirDeletedEvent, FileModifiedEvent, FileMovedEvent, FileOpenedEvent

from lib import QueryWatcher
from lib.QueryRegistry import loadQueries, queryRegistry


def writeSql(path: Path, name: str, statement: str) -> None:
    path.write_text(f"-- name: {name}\n{statement}\n", encoding="utf-8")


class FakeTimer:
    instances: list["FakeTimer"] = []

    def __init__(self, interval: float, callback):
        self.interval = interval
        self.callback = callback
        self.daemon = False
        self.started = False
        self.cancelled = False
        self.instances.append(self)

    def start(self) -> None:
        self.started = True

    def cancel(self) -> None:
        self.cancelled = True


@pytest.fixture
def watcher(monkeypatch, tmp_path):
    FakeTimer.instances = []
    monkeypatch.setattr(QueryWatcher.threading, "Timer", FakeTimer)
    for name in ("queries", "nameToFile", "fileToNames"):
        monkeypatch.setattr(queryRegistry, name, {})
    return QueryWatcher.QueryWatcher(str(tmp_path), 50)


def test_debounce_retains_multiple_changed_sql_paths_and_full_scans(
    watcher, monkeypatch, tmp_path
):
    first = tmp_path / "first.sql"
    second = tmp_path / "second.sql"
    writeSql(first, "first.value", "SELECT 1;")
    writeSql(second, "second.value", "SELECT 2;")
    loadQueries(str(tmp_path))

    realScan = QueryWatcher.scanSqlQueries
    scannedFolders: list[str] = []

    def countedScan(folderPath: str):
        scannedFolders.append(folderPath)
        return realScan(folderPath)

    monkeypatch.setattr(QueryWatcher, "scanSqlQueries", countedScan)
    writeSql(first, "first.value", "SELECT 10;")
    writeSql(second, "second.value", "SELECT 20;")

    watcher.scheduleReload(str(first))
    watcher.scheduleReload(str(second))

    assert watcher.pendingFiles == {str(first), str(second)}
    assert FakeTimer.instances[0].cancelled is True
    assert watcher.reload() is True
    assert scannedFolders == [str(tmp_path)]
    assert queryRegistry.queries["first.value"] == "SELECT 10;"
    assert queryRegistry.queries["second.value"] == "SELECT 20;"


def test_deletion_followed_by_another_change_removes_deleted_queries(
    watcher, tmp_path
):
    deleted = tmp_path / "deleted.sql"
    remaining = tmp_path / "remaining.sql"
    writeSql(deleted, "deleted.value", "SELECT 1;")
    writeSql(remaining, "remaining.value", "SELECT 2;")
    loadQueries(str(tmp_path))

    deleted.unlink()
    writeSql(remaining, "remaining.value", "SELECT 22;")
    watcher.scheduleReload(str(deleted))
    watcher.scheduleReload(str(remaining))

    assert watcher.reload() is True
    assert "deleted.value" not in queryRegistry.queries
    assert queryRegistry.queries["remaining.value"] == "SELECT 22;"
    assert str(deleted) not in queryRegistry.fileToNames


def test_failed_batch_requeues_all_paths_for_full_scan_recovery(
    watcher, tmp_path
):
    first = tmp_path / "first.sql"
    second = tmp_path / "second.sql"
    writeSql(first, "first.value", "SELECT 1;")
    writeSql(second, "second.value", "SELECT 2;")
    loadQueries(str(tmp_path))

    writeSql(first, "first.value", "SELECT 10;")
    second.write_text("-- name:\nSELECT broken;\n", encoding="utf-8")
    watcher.scheduleReload(str(first))
    watcher.scheduleReload(str(second))

    assert watcher.reload() is False
    assert queryRegistry.queries == {
        "first.value": "SELECT 1;",
        "second.value": "SELECT 2;",
    }
    assert watcher.pendingFiles == {str(first), str(second)}

    writeSql(second, "second.value", "SELECT 20;")
    watcher.scheduleReload(str(second))

    assert watcher.reload() is True
    assert queryRegistry.queries == {
        "first.value": "SELECT 10;",
        "second.value": "SELECT 20;",
    }
    assert watcher.pendingFiles == set()


def test_concurrent_reload_publication_uses_latest_published_snapshot(
    watcher, monkeypatch, tmp_path
):
    first = tmp_path / "first.sql"
    second = tmp_path / "second.sql"
    writeSql(first, "first.value", "SELECT 1;")
    writeSql(second, "second.value", "SELECT 2;")
    loadQueries(str(tmp_path))
    writeSql(first, "first.value", "SELECT 10;")
    writeSql(second, "second.value", "SELECT 20;")

    firstParseEntered = threading.Event()
    releaseFirstParse = threading.Event()
    realParse = QueryWatcher.parseSqlFile

    def blockingParse(filePath: str):
        if filePath == str(first):
            firstParseEntered.set()
            assert releaseFirstParse.wait(timeout=2)
        return realParse(filePath)

    class TrackedLock:
        def __init__(self):
            self.lock = threading.Lock()
            self.attemptGuard = threading.Lock()
            self.attempts = 0
            self.secondAttempted = threading.Event()

        def __enter__(self):
            with self.attemptGuard:
                self.attempts += 1
                if self.attempts == 2:
                    self.secondAttempted.set()
            self.lock.acquire()
            return self

        def __exit__(self, excType, excValue, traceback):
            self.lock.release()

    trackedLock = TrackedLock()
    monkeypatch.setattr(QueryWatcher, "parseSqlFile", blockingParse)
    monkeypatch.setattr(watcher, "publishLock", trackedLock)
    results: list[bool] = []

    watcher.scheduleReload(str(first))
    firstThread = threading.Thread(target=lambda: results.append(watcher.reload()))
    firstThread.start()
    assert firstParseEntered.wait(timeout=2)

    watcher.scheduleReload(str(second))
    secondThread = threading.Thread(target=lambda: results.append(watcher.reload()))
    secondThread.start()
    assert trackedLock.secondAttempted.wait(timeout=2)
    releaseFirstParse.set()
    firstThread.join(timeout=2)
    secondThread.join(timeout=2)

    assert not firstThread.is_alive()
    assert not secondThread.is_alive()
    assert results == [True, True]
    assert queryRegistry.queries["first.value"] == "SELECT 10;"
    assert queryRegistry.queries["second.value"] == "SELECT 20;"


def test_only_sql_file_changes_schedule_a_reload(watcher, monkeypatch):
    changedPaths: list[str] = []
    monkeypatch.setattr(watcher, "scheduleReload", changedPaths.append)

    for event in (
        FileMovedEvent("/queries/upload.tmp", "/queries/created.sql"),
        FileMovedEvent("/queries/deleted.sql", "/queries/deleted.bak"),
        FileModifiedEvent("/queries/changed.SQL"),
        FileOpenedEvent("/queries/read.sql"),
        FileModifiedEvent("/queries/notes.txt"),
        DirDeletedEvent("/queries/folder.sql"),
    ):
        watcher.dispatch(event)

    assert changedPaths == ["/queries/created.sql", "/queries/deleted.sql", "/queries/changed.SQL"]


def test_failed_partial_reload_keeps_last_good_queries(watcher, tmp_path):
    queryFile = tmp_path / "query.sql"
    writeSql(queryFile, "query.value", "SELECT 1;")
    loadQueries(str(tmp_path))
    queryFile.write_text("-- name:\nSELECT broken;\n", encoding="utf-8")
    watcher.scheduleReload(str(queryFile))

    assert watcher.reload() is False
    assert queryRegistry.queries == {"query.value": "SELECT 1;"}
    assert queryRegistry.nameToFile == {"query.value": str(queryFile)}
    assert queryRegistry.fileToNames == {str(queryFile): {"query.value"}}


def test_folder_watch_publishes_edits_and_stops_with_close(monkeypatch, tmp_path):
    for name in ("queries", "nameToFile", "fileToNames"):
        monkeypatch.setattr(queryRegistry, name, {})
    published = threading.Event()
    publish = queryRegistry.setAll

    def setAll(*snapshot):
        publish(*snapshot)
        published.set()

    monkeypatch.setattr(queryRegistry, "setAll", setAll)
    watcher = QueryWatcher.QueryWatcher(str(tmp_path), 50)
    watcher.start()
    try:
        writeSql(tmp_path / "hot.sql", "hot.select", "SELECT 1;")
        assert published.wait(timeout=5)
        assert queryRegistry.requireQuery("hot.select") == "SELECT 1;"
    finally:
        watcher.close()
    assert not watcher.observer.is_alive()
