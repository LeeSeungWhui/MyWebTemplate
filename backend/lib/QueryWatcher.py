"""
파일명: backend/lib/QueryWatcher.py
작성자: LSH
갱신일: 2026-12-25
설명: 쿼리 폴더를 감시해 바뀐 SQL을 재시작 없이 등록부에 반영
"""

import json
import os
import threading
import time

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from lib.Logger import logger
from lib.QueryRegistry import parseSqlFile, queryRegistry, scanSqlQueries


class QueryWatcher(FileSystemEventHandler):
    """
    설명: 짧은 시간에 몰린 변경을 묶어 한 번만 다시 읽음
    처리 규칙: 파일 하나가 바뀌면 그 파일만, 여러 파일·삭제·경로를 모르는 변경은 폴더 전체를 다시 읽는다
    실패 동작: 읽기에 실패하면 게시된 쿼리를 유지하고, 밀린 변경을 다음 시도에 합친다
    갱신일: 2026-12-25
    """

    def __init__(self, queryDir: str, debounceMs: int) -> None:
        super().__init__()
        self.queryDir = queryDir
        self.debounceMs = debounceMs
        self.pendingFiles: set[str] = set()
        self.pendingLock = threading.Lock()
        self.publishLock = threading.Lock()
        self.timer: threading.Timer | None = None
        self.observer = Observer()

    def start(self) -> None:
        """설명: 하위 폴더까지 감시를 시작. 갱신일: 2026-12-25"""
        self.observer.schedule(self, self.queryDir, recursive=True)
        self.observer.start()

    def close(self) -> None:
        """설명: 감시 스레드를 먼저 종료한 뒤 예약된 재로딩 타이머를 취소. 갱신일: 2026-12-25"""
        self.observer.stop()
        self.observer.join()
        with self.pendingLock:
            if self.timer is not None:
                self.timer.cancel()

    def on_any_event(self, event: FileSystemEvent) -> None:
        """설명: SQL 파일의 생성·수정·이동·삭제만 재로딩 대상으로 접수. 갱신일: 2026-12-25"""
        if event.is_directory or event.event_type not in ("created", "modified", "moved", "deleted"):
            return
        for path in {os.fsdecode(event.src_path), os.fsdecode(event.dest_path)}:
            if path.lower().endswith(".sql"):
                self.scheduleReload(path)

    def scheduleReload(self, changedPath: str) -> None:
        """설명: 변경 파일을 기록하고 디바운스 타이머를 다시 시작. 갱신일: 2026-12-25"""
        with self.pendingLock:
            self.pendingFiles.add(os.path.normpath(changedPath))
            if self.timer is not None:
                self.timer.cancel()
            self.timer = threading.Timer(self.debounceMs / 1000, self.reload)
            self.timer.daemon = True
            self.timer.start()

    def reload(self) -> bool:
        """설명: 모인 변경을 읽어 게시. 갱신일: 2026-12-25"""
        started = time.perf_counter()
        # 읽기와 게시를 한 임계 구역에 두어 오래된 스냅샷이 최신 게시를 덮어쓰지 않게 한다.
        with self.publishLock:
            with self.pendingLock:
                changedFiles = self.pendingFiles
                self.pendingFiles = set()
            changedFile = next(iter(changedFiles)) if len(changedFiles) == 1 else self.queryDir
            try:
                if changedFile != self.queryDir and os.path.isfile(changedFile):
                    snapshot = self._replaceFile(changedFile)
                else:
                    snapshot = scanSqlQueries(self.queryDir)
            except Exception as error:
                with self.pendingLock:
                    self.pendingFiles |= changedFiles
                logger.error(json.dumps({
                    "event": "query.reload.error", "file": changedFile, "error": str(error),
                }, ensure_ascii=False))
                return False
            queryRegistry.setAll(*snapshot)
        logger.info(json.dumps({
            "event": "query.reload",
            "file": changedFile,
            "count": len(snapshot[0]),
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }, ensure_ascii=False))
        return True

    @staticmethod
    def _replaceFile(filePath: str) -> tuple[dict[str, str], dict[str, str], dict[str, set[str]]]:
        """설명: 게시된 상태에서 파일 하나의 쿼리만 바꾼 새 스냅샷. 다른 파일과 겹치는 이름은 ValueError. 갱신일: 2026-12-25"""
        pairs = parseSqlFile(filePath)
        nameToFile = {name: path for name, path in queryRegistry.nameToFile.items() if path != filePath}
        queries = {name: queryRegistry.queries[name] for name in nameToFile}
        for name, sql in pairs:
            if name in queries:
                raise ValueError(f"duplicate query key across files: {name}")
            queries[name] = sql
            nameToFile[name] = filePath
        return queries, nameToFile, {**queryRegistry.fileToNames, filePath: {name for name, _ in pairs}}
