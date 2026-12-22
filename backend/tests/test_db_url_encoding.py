from configparser import ConfigParser
import os
import sys


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def testPostgresUrlRoundTripsReservedUserInfo():
    from lib.Config import buildNetworkDbUrl

    dbUrl = buildNetworkDbUrl(
        scheme="postgresql",
        host="localhost",
        port="5432",
        database="sample_db",
        user="demo@user",
        password="p@ss:wo/rd+space ok",
    )

    from sqlalchemy.engine import make_url

    assert make_url(dbUrl).username == "demo@user"
    assert make_url(dbUrl).password == "p@ss:wo/rd+space ok"


def testBuildPostgresqlUrlEncodesUserInfo():
    from lib.Config import buildNetworkDbUrl

    dbUrl = buildNetworkDbUrl(
        scheme="postgresql",
        host="127.0.0.1",
        port="5432",
        database="appdb",
        user="team:user",
        password="!:@",
    )

    assert dbUrl == "postgresql://team%3Auser:%21%3A%40@127.0.0.1:5432/appdb"


def testBuildPostgresqlUrlWrapsIpv6Host():
    from lib.Config import buildNetworkDbUrl

    dbUrl = buildNetworkDbUrl(
        scheme="postgresql",
        host="::1",
        port="5432",
        database="appdb",
        user="demo",
        password="secret",
    )

    assert dbUrl == "postgresql://demo:secret@[::1]:5432/appdb"


def testBuildPostgresqlUrlKeepsBracketedIpv6Host():
    from lib.Config import buildNetworkDbUrl

    dbUrl = buildNetworkDbUrl(
        scheme="postgresql",
        host="[::1]",
        port="5432",
        database="appdb",
        user="demo",
        password="secret",
    )

    assert dbUrl == "postgresql://demo:secret@[::1]:5432/appdb"


def testDatabaseTargetsExcludeMigratorEvenWhenItUsesThePrimaryName():
    from sqlalchemy.engine import make_url
    from lib.Config import getDatabaseTargets

    config = ConfigParser()
    config.read_dict({
        "DATABASE": {"name": "main_db", "type": "postgresql", "database": "sample_test", "user": "app"},
        "DATABASE_MIGRATOR": {"name": "main_db", "type": "postgresql", "database": "sample_test", "user": "migrator"},
    })
    urls = getDatabaseTargets(config)
    assert list(urls) == ["main_db"]
    assert make_url(urls["main_db"]).username == "app"
