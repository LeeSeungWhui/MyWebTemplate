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
    ("SERVER", "frontendHost", "@project.api"),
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
    path = tmp_path / "driver.ini"
    path.write_text(f"[DATABASE]\ntype = {dbType}\ndatabase = example_test\n", encoding="utf-8")
    with pytest.raises(RuntimeError, match=f"{reason}.*type = postgresql"):
        Config.getDatabaseTargets(Config.loadConfig(str(path)))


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
        f"[SERVER]\nruntime={mode}\nbackendHost=@project.api\nfrontendHost=@project.web\n"
        "[CORS]\nallow_origins=@project.web\n[PASSWORD_RESET]\npublic_origin=@project.core\n",
        encoding="utf-8",
    )
    config = Config.loadConfig(str(ini))
    origins = source[group]
    expected = origins["core"] if group == "live" else "http://127.0.0.1:4100," + origins["core"]
    assert config["SERVER"]["frontendHost"] == config["CORS"]["allow_origins"] == expected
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


@pytest.mark.parametrize("appEnv, runtime, env, allowed", [
    ("test", "TEST", "", True), ("TEST", "CI", "", True), ("ci", "TEST", "", False),
    ("test", "DEV", "", False), ("test", "PROD", "", False), ("test", "TEST", "dev", False),
    ("test", "", "unknown", False), ("", "TEST", "", False),
])
def testSqliteRequiresExplicitTestAcrossAllCallers(tmp_path, monkeypatch, appEnv, runtime, env, allowed):
    from db.target import configuredDatabaseUrl, explicitDatabaseUrl
    from lib.Database import DatabaseManager

    path = tmp_path / "mode.ini"
    path.write_text(f"[SERVER]\nruntime={runtime}\n[DATABASE]\ntype=sqlite\ndatabase=:memory:\n", encoding="utf-8")
    monkeypatch.setenv("BACKEND_CONFIG", str(path))
    monkeypatch.setenv("APP_ENV", appEnv)
    monkeypatch.setenv("ENV", env)
    config = Config.loadConfig(str(path))
    url = "sqlite:///:memory:"
    if allowed:
        assert Config.getDatabaseTargets(config) == {"database": url}
        assert configuredDatabaseUrl(config["DATABASE"]).drivername == "sqlite+aiosqlite"
        assert explicitDatabaseUrl(url).drivername == "sqlite+aiosqlite"
        assert DatabaseManager(url).dialectName == "sqlite"
    else:
        for resolve in (
            lambda: Config.getDatabaseTargets(config), lambda: configuredDatabaseUrl(config["DATABASE"]),
            lambda: explicitDatabaseUrl(url), lambda: DatabaseManager(url),
        ):
            with pytest.raises(RuntimeError, match="SQLite requires APP_ENV=test"):
                resolve()


def testUppercaseTestEnvironmentAllowsOnlyTestSqlite(monkeypatch, tmp_path):
    monkeypatch.setenv("APP_ENV", "TEST")
    monkeypatch.delenv("MYWEB_ALLOW_NON_TEST_DB", raising=False)
    assert Config.asyncDatabaseDriver("sqlite") == "sqlite+aiosqlite"
    with pytest.raises(RuntimeError, match="Non-test database target"):
        Config.ensureAllowedDatabaseTarget("sqlite", str(tmp_path / "live.sqlite"))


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


def testRuntimeReloadAndPathChangesAreRejectedWithoutMutation(tmp_path):
    firstPath = tmp_path / "first.ini"
    secondPath = tmp_path / "second.ini"
    writeConfig(firstPath, "first")
    writeConfig(secondPath, "second")
    firstConfig = Config.getConfig(str(firstPath))

    with pytest.raises(RuntimeError, match="restart the process"):
        Config.getConfig(str(secondPath))
    with pytest.raises(RuntimeError, match="restart the process"):
        Config.getConfig(str(firstPath), forceReload=True)
    with pytest.raises(RuntimeError, match="restart the process"):
        Config.reloadConfig()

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


@pytest.mark.parametrize("appEnv", ["dev", "test", "prod", None, "unknown"])
@pytest.mark.parametrize("dbType", ["postgresql", "mysql", "mariadb", "sqlite"])
def testSharedDatabaseGuardUsesTargetAndExactApproval(monkeypatch, tmp_path, appEnv, dbType):
    if appEnv is None:
        monkeypatch.delenv("APP_ENV", raising=False)
    else:
        monkeypatch.setenv("APP_ENV", appEnv)
    testTarget = str(tmp_path / "backend_test.sqlite") if dbType == "sqlite" else "backend_test"
    liveTarget = str(tmp_path / "backend.sqlite") if dbType == "sqlite" else "backend"
    if dbType in {"mysql", "mariadb"} or (dbType == "sqlite" and appEnv != "test"):
        from lib.Database import DatabaseManager
        from db.target import explicitDatabaseUrl
        from sqlalchemy.engine import URL

        monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "1")
        for target in (testTarget, liveTarget):
            with pytest.raises(RuntimeError, match="Unsupported database target type"):
                Config.ensureAllowedDatabaseTarget(dbType, target)
            with pytest.raises(RuntimeError, match="Unsupported database target type"):
                DatabaseManager(URL.create(dbType, database=target))
            with pytest.raises(RuntimeError, match="Unsupported database target type"):
                explicitDatabaseUrl(URL.create(dbType, database=target))
        return
    monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "true")
    Config.ensureAllowedDatabaseTarget(dbType, testTarget)
    with pytest.raises(RuntimeError, match="MYWEB_ALLOW_NON_TEST_DB=1"):
        Config.ensureAllowedDatabaseTarget(dbType, liveTarget)
    monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "1")
    Config.ensureAllowedDatabaseTarget(dbType, liveTarget)


def testSqliteMemoryIsIsolatedButATestNamedSymlinkToLiveIsNot(monkeypatch, tmp_path):
    monkeypatch.delenv("MYWEB_ALLOW_NON_TEST_DB", raising=False)
    Config.ensureAllowedDatabaseTarget("sqlite", ":memory:")
    link = tmp_path / "data_test.db"
    link.symlink_to(tmp_path / "data.db")
    with pytest.raises(RuntimeError, match="Non-test database target"):
        Config.ensureAllowedDatabaseTarget("sqlite", str(link))
