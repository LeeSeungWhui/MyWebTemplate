from concurrent.futures import ThreadPoolExecutor
from threading import Event, Lock

import pytest

from lib import Config


@pytest.fixture(autouse=True)
def isolatedConfigCache(monkeypatch):
    monkeypatch.setattr(Config, "configCache", None)
    monkeypatch.setattr(Config, "configCachePath", None)


def writeConfig(path, value):
    path.write_text(f"[TEST]\nvalue = {value}\n", encoding="utf-8")


def testLoadConfigPreservesLiteralPercentCharacters(tmp_path):
    configPath = tmp_path / "percent.ini"
    writeConfig(configPath, "secret%value%(name)s")

    config = Config.loadConfig(str(configPath))

    assert config["TEST"]["value"] == "secret%value%(name)s"


@pytest.mark.parametrize("section, field, value", [
    ("SERVER", "backendHost", "@project.unknown"),
    ("CORS", "allow_origins", "http://localhost,@project.weeb"),
    ("PASSWORD_RESET", "public_origin", "@project.core/"),
])
def testRejectsUnresolvedPublicAddress(tmp_path, section, field, value):
    path = tmp_path / "public.ini"
    path.write_text(f"[{section}]\n{field} = {value}\n", encoding="utf-8")
    with pytest.raises(ValueError, match=f"Invalid project reference.*{field}"):
        Config.loadConfig(str(path))


@pytest.mark.parametrize("dbType, reason", [
    ("", "Missing database target type"),
    ("invalid", "Unsupported database target type"),
])
def testDatabaseTypeDiagnostic(tmp_path, dbType, reason):
    from db.target import configuredDatabaseUrl

    path = tmp_path / "driver.ini"
    path.write_text(f"[DATABASE]\ntype = {dbType}\ndatabase = example_test\n", encoding="utf-8")
    with pytest.raises(RuntimeError, match=f"{reason}.*type = postgresql"):
        configuredDatabaseUrl(Config.loadConfig(str(path))["DATABASE"])


@pytest.mark.parametrize("mode, group", [("PROD", "live"), ("DEV", "local"), ("TEST", "local")])
def testSelectedProjectOriginsAndRuntimeCache(tmp_path, monkeypatch, mode, group):
    import json
    from lib.Project import loadProject, runtimeProject

    monkeypatch.setenv("APP_ENV", mode)
    monkeypatch.delenv("ENV", raising=False)
    path = tmp_path / "consumer.json"
    source = loadProject()
    source["name"] = "소비자"
    source["live"]["core"] = "https://portal.example.org"
    source["local"]["core"] = "https://portal.localhost:4443"
    path.write_text(json.dumps(source), encoding="utf-8")
    monkeypatch.setenv("MYWEB_PROJECT_FILE", str(path))
    ini = tmp_path / "public.ini"
    ini.write_text(
        f"[SERVER]\nruntime={mode}\nbackendHost=@project.api\n"
        "[CORS]\nallow_origins=@project.web\n[PASSWORD_RESET]\npublic_origin=@project.core\n",
        encoding="utf-8",
    )
    config = Config.loadConfig(str(ini))
    origins = source[group]
    expected = origins["core"] if group == "live" else "http://127.0.0.1:4100," + origins["core"]
    assert config["CORS"]["allow_origins"] == expected
    assert config["SERVER"]["backendHost"] == origins["api"]
    assert config["PASSWORD_RESET"]["public_origin"] == origins["core"]
    changed = {**source, "name": "새 소비자"}
    path.write_text(json.dumps(changed), encoding="utf-8")
    assert runtimeProject() == source
    assert loadProject(path) == changed
    replacement = tmp_path / "next.json"
    path.rename(replacement)
    monkeypatch.setenv("MYWEB_PROJECT_FILE", str(replacement))
    assert runtimeProject() == changed


def testSamePathConcurrentAccessPublishesOneSnapshot(tmp_path, monkeypatch):
    configPath = tmp_path / "same.ini"
    writeConfig(configPath, "same")
    originalLoadConfig = Config.loadConfig
    loadEntered = Event()
    releaseLoad = Event()
    countLock = Lock()
    loadCount = 0

    def delayedLoadConfig(filename):
        nonlocal loadCount
        with countLock:
            loadCount += 1
        loadEntered.set()
        assert releaseLoad.wait(timeout=5)
        return originalLoadConfig(filename)

    monkeypatch.setattr(Config, "loadConfig", delayedLoadConfig)
    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = [executor.submit(Config.getConfig, str(configPath)) for _ in range(8)]
        assert loadEntered.wait(timeout=5)
        releaseLoad.set()
        results = [future.result(timeout=5) for future in futures]

    assert loadCount == 1
    assert all(config is results[0] for config in results)
    assert results[0]["TEST"]["value"] == "same"


def testRuntimePathChangeIsRejectedWithoutMutation(tmp_path):
    firstPath = tmp_path / "first.ini"
    secondPath = tmp_path / "second.ini"
    writeConfig(firstPath, "first")
    writeConfig(secondPath, "second")
    firstConfig = Config.getConfig(str(firstPath))

    with pytest.raises(RuntimeError, match="restart the process"):
        Config.getConfig(str(secondPath))

    assert Config.configCache is firstConfig
    assert Config.configCachePath == Config.resolvePath(str(firstPath))
    assert Config.getConfig(str(firstPath))["TEST"]["value"] == "first"


def testConcurrentDifferentPathNeverReturnsWrongConfiguration(tmp_path, monkeypatch):
    firstPath = tmp_path / "first.ini"
    secondPath = tmp_path / "second.ini"
    writeConfig(firstPath, "first")
    writeConfig(secondPath, "second")
    originalLoadConfig = Config.loadConfig
    firstLoadEntered = Event()
    releaseFirstLoad = Event()

    def delayedLoadConfig(filename):
        if Config.resolvePath(filename) == Config.resolvePath(str(firstPath)):
            firstLoadEntered.set()
            assert releaseFirstLoad.wait(timeout=5)
        return originalLoadConfig(filename)

    monkeypatch.setattr(Config, "loadConfig", delayedLoadConfig)
    with ThreadPoolExecutor(max_workers=2) as executor:
        firstFuture = executor.submit(Config.getConfig, str(firstPath))
        assert firstLoadEntered.wait(timeout=5)
        secondFuture = executor.submit(Config.getConfig, str(secondPath))
        releaseFirstLoad.set()
        firstConfig = firstFuture.result(timeout=5)
        with pytest.raises(RuntimeError, match="restart the process"):
            secondFuture.result(timeout=5)

    assert firstConfig["TEST"]["value"] == "first"
    assert Config.configCache is firstConfig
    assert Config.configCachePath == Config.resolvePath(str(firstPath))


@pytest.mark.parametrize("dbType", ["mysql", "mariadb", "sqlite"])
@pytest.mark.parametrize("target", ["backend_test", "backend", ":memory:"])
def testOtherDatabasesAreRefusedEvenWithApproval(monkeypatch, dbType, target):
    from sqlalchemy.engine import URL
    from db.target import explicitDatabaseUrl
    from lib.Database import DatabaseManager

    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "1")
    url = URL.create(dbType, database=target)
    for refuse in (
        lambda: Config.ensureAllowedDatabaseTarget(dbType, target), lambda: DatabaseManager(url),
        lambda: explicitDatabaseUrl(url),
    ):
        with pytest.raises(RuntimeError, match="Unsupported database target type"):
            refuse()


@pytest.mark.parametrize("appEnv", ["dev", "test", "prod", None, "unknown"])
def testSharedDatabaseGuardUsesTargetAndExactApproval(monkeypatch, appEnv):
    if appEnv is None:
        monkeypatch.delenv("APP_ENV", raising=False)
    else:
        monkeypatch.setenv("APP_ENV", appEnv)
    monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "true")
    Config.ensureAllowedDatabaseTarget("postgresql", "backend_test")
    with pytest.raises(RuntimeError, match="MYWEB_ALLOW_NON_TEST_DB=1"):
        Config.ensureAllowedDatabaseTarget("postgresql", "backend")
    monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "1")
    Config.ensureAllowedDatabaseTarget("postgresql", "backend")
