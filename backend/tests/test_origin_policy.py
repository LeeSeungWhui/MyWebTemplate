"""[CORS] 설정 하나가 허용 출처를 정한다."""

from configparser import ConfigParser

import pytest

from lib.OriginPolicy import loadOriginPolicy, normalizeOrigin, validateOriginRegex


def policy(**cors):
    config = ConfigParser(interpolation=None)
    config.read_dict({"CORS": cors})
    return loadOriginPolicy(config)


def testOnlyConfiguredOriginsAreAllowed():
    allowed = policy(allow_origins="http://localhost:3000, https://WEB.example:443/")
    assert allowed.originList == ("http://localhost:3000", "https://web.example")
    assert allowed.allows("https://web.example")
    for origin in ("http://127.0.0.1:3000", "http://localhost:4100", "https://web.example.evil", "http://web.example"):
        assert not allowed.allows(origin)
    assert not policy().allows("http://localhost:3000")


def testRegexMatchesTheWholeOrigin():
    allowed = policy(allow_origin_regex=r"https://allowed\.example")
    assert allowed.allows("https://allowed.example")
    assert not allowed.allows("https://allowed.example.evil")


@pytest.mark.parametrize("entry", ["*", "null", "https://web.example,*", "https://*.example.com", "https://*", "web.example", "ftp://web.example", "https://web.example:x"])
def testNonExplicitOriginStopsStartup(entry):
    with pytest.raises(ValueError, match="allow_origins"):
        policy(allow_origins=entry)


@pytest.mark.parametrize(("value", "expected"), [
    ("https://Web.Example:443/login?next=1", "https://web.example"),
    ("http://[::1]:3000", "http://[::1]:3000"),
    ("http://localhost:80", "http://localhost"),
    ("malformed-origin", None), ("null", None), ("", None), ("https://", None), ("https://[bad", None),
])
def testOriginAndRefererNormalization(value, expected):
    assert normalizeOrigin(value) == expected


@pytest.mark.parametrize("originRegex", [
    ".*", "^.*$", "https://.*", r"^https?://[^/]+$", r"^https://[^/]+\.com$", r"^http://[^/]+\.net$", "null",
])
def testRegexRejectsBroadPatterns(originRegex):
    with pytest.raises(ValueError, match="allow_origin_regex is too broad"):
        validateOriginRegex(originRegex)


def testRegexRejectsInvalidSyntaxAndAllowsNarrowPattern():
    with pytest.raises(ValueError, match="invalid allow_origin_regex"):
        validateOriginRegex("[")
    narrowPattern = r"^https://([a-z0-9-]+\.)?example\.com$"
    assert validateOriginRegex(narrowPattern) == narrowPattern
