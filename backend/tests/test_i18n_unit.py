from lib.I18n import MESSAGES, detectLocale
from lib.Response import isSafeErrorCode, isSafeErrorMessage
from lib.ServiceError import SERVICE_ERROR_SPECS


class LocaleRequest:
    def __init__(self, acceptLanguage):
        self.headers = {"Accept-Language": acceptLanguage}


def testDetectLocaleHonorsQualityAndZeroExclusion():
    assert detectLocale(LocaleRequest("ko-KR;q=0, en-US;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("en-US;q=0.4, ko-KR;q=0.9")) == "ko"


def testDetectLocalePreservesHeaderOrderForEqualQuality():
    assert detectLocale(LocaleRequest("ko;q=0.7, en;q=0.7")) == "ko"
    assert detectLocale(LocaleRequest("en;q=0.7, ko;q=0.7")) == "en"


def testDetectLocaleDefaultsToKoreanUnlessExcluded():
    for value in (None, "", "*", "ja-JP, fr;q=0.8", "ko;q=invalid, en;q=0", "en;q=0"):
        assert detectLocale(LocaleRequest(value)) == "ko"
    assert detectLocale(LocaleRequest("ko;q=0")) == "en"


def testDetectLocaleRejectsMalformedRangesAndDuplicateQuality():
    assert detectLocale(LocaleRequest("ko-;q=1, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko--KR;q=1, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko;q=0.8;q=0, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko;q=+0.8, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko;q=1e-1, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko;q=0.1234, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko-한글;q=1, en;q=0.5")) == "en"
    assert detectLocale(LocaleRequest("ko;q=0.², en;q=0.5")) == "en"


def testDetectLocaleAcceptsRfcQualityWithEmptyFraction():
    assert detectLocale(LocaleRequest("ko;q=1., en;q=0.5")) == "ko"
    assert detectLocale(LocaleRequest("ko;q=0., en;q=0.5")) == "en"


def testEveryErrorCodeHasOneStatusAndSafeMessagesInBothLanguages():
    for locale in ("ko", "en"):
        assert MESSAGES[locale].keys() == SERVICE_ERROR_SPECS.keys()
        assert all(isSafeErrorMessage(message) for message in MESSAGES[locale].values())
    for code, status in SERVICE_ERROR_SPECS.items():
        assert isSafeErrorCode(code)
        assert code.split("_")[1] == str(status)
