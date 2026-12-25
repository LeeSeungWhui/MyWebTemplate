"""Resolve the configured PostgreSQL target without losing or re-parsing credentials."""

from configparser import ConfigParser

import pytest
from sqlalchemy.engine import make_url

from db.target import configuredDatabaseUrl


def target(**fields: str):
    config = ConfigParser(interpolation=None)
    config.read_dict({"DATABASE": {"type": "postgresql", "database": "sample_test", **fields}})
    return configuredDatabaseUrl(config["DATABASE"])


@pytest.mark.parametrize(("user", "password"), [("demo@user", "p@ss:wo/rd+space ok"), ("team:user", "!:@%2F")])
def testCredentialsRoundTripReservedCharacters(user, password):
    url = target(user=user, password=password)

    assert (url.username, url.password) == (user, password)
    parsed = make_url(url.render_as_string(hide_password=False))
    assert (parsed.username, parsed.password, parsed.host, parsed.database) == (user, password, "localhost", "sample_test")
    assert password not in str(url)


@pytest.mark.parametrize("host", ["::1", "[::1]"])
def testIpv6HostIsAcceptedWithOrWithoutBrackets(host):
    url = target(host=host, port="5433")

    assert (url.drivername, url.host, url.port) == ("postgresql+asyncpg", "::1", 5433)
    assert "@[::1]:5433/" in target(host=host, port="5433", user="app").render_as_string()


@pytest.mark.parametrize("database", ["live/sample_test", "live?database=sample_test", "live#sample_test", "live%2Fsample_test"])
def testDatabaseNameCannotCarryUrlSyntax(database):
    with pytest.raises(RuntimeError, match="plain database name"):
        target(database=database)
