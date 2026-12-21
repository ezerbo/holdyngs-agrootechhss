"""Copernicus auth: OAuth2 client_credentials, token caching, and the mock-mode switch."""
import importlib

import httpx
import pytest

from app import config, satellite

TOKEN_URL = "https://identity.example/token"
PROCESS_URL = "https://sh.example/process"


class FakeCopernicus:
    """Stands in for httpx.post: issues tokens and answers the Process API."""

    def __init__(self, expires_in=600, process_statuses=(200,)):
        self.token_requests: list[dict] = []
        self.process_auth: list[str] = []
        self.expires_in = expires_in
        self.process_statuses = list(process_statuses)

    def __call__(self, url, *, timeout=None, data=None, headers=None, json=None):
        request = httpx.Request("POST", url)
        if url == TOKEN_URL:
            self.token_requests.append(data)
            n = len(self.token_requests)
            return httpx.Response(200, request=request,
                                  json={"access_token": f"tok-{n}", "expires_in": self.expires_in})
        self.process_auth.append(headers["Authorization"])
        status = self.process_statuses.pop(0) if self.process_statuses else 200
        return httpx.Response(status, request=request, content=b"tiff")


@pytest.fixture
def copernicus(monkeypatch):
    monkeypatch.setattr(config, "COPERNICUS_TOKEN_URL", TOKEN_URL)
    monkeypatch.setattr(config, "COPERNICUS_PROCESS_URL", PROCESS_URL)
    monkeypatch.setattr(config, "COPERNICUS_CLIENT_ID", "sh-test-client")
    monkeypatch.setattr(config, "COPERNICUS_CLIENT_SECRET", "test-secret")
    monkeypatch.setattr(satellite, "_token", {"value": None, "expires_at": 0.0})

    def install(**kwargs):
        fake = FakeCopernicus(**kwargs)
        monkeypatch.setattr(satellite.httpx, "post", fake)
        return fake
    return install


def test_token_request_uses_the_client_credentials_grant(copernicus):
    fake = copernicus()
    assert satellite._access_token() == "tok-1"
    assert fake.token_requests == [{
        "grant_type": "client_credentials",
        "client_id": "sh-test-client",
        "client_secret": "test-secret",
    }]


def test_token_is_reused_until_it_nears_expiry(copernicus):
    fake = copernicus(expires_in=600)
    assert satellite._access_token() == "tok-1"
    assert satellite._access_token() == "tok-1"
    assert len(fake.token_requests) == 1


def test_token_close_to_expiry_is_refreshed(copernicus):
    fake = copernicus(expires_in=30)          # shorter than the safety margin
    satellite._access_token()
    satellite._access_token()
    assert len(fake.token_requests) == 2


def test_process_call_refreshes_the_token_once_on_401(copernicus):
    fake = copernicus(process_statuses=[401, 200])
    satellite._process({"any": "body"})
    assert fake.process_auth == ["Bearer tok-1", "Bearer tok-2"]


def test_process_call_gives_up_after_a_second_401(copernicus):
    copernicus(process_statuses=[401, 401])
    with pytest.raises(httpx.HTTPStatusError):
        satellite._process({"any": "body"})


def test_without_credentials_the_synthetic_scene_is_used(monkeypatch):
    monkeypatch.setattr(config, "MOCK_MODE", False)
    monkeypatch.setattr(config, "COPERNICUS_CLIENT_ID", "")
    monkeypatch.setattr(config, "COPERNICUS_CLIENT_SECRET", "")
    monkeypatch.setattr(satellite, "fetch_copernicus",
                        lambda _: pytest.fail("must not call Copernicus without credentials"))
    square = {"type": "Polygon", "coordinates": [[[-1.53, 12.36], [-1.52, 12.36],
                                                  [-1.52, 12.37], [-1.53, 12.37], [-1.53, 12.36]]]}
    assert "B4" in satellite.fetch(square)


@pytest.mark.parametrize("raw,expected", [(None, True), ("true", True), ("TRUE", True),
                                          ("false", False), ("0", False)])
def test_mock_mode_defaults_to_on(monkeypatch, raw, expected):
    if raw is None:
        monkeypatch.delenv("MOCK_MODE", raising=False)
    else:
        monkeypatch.setenv("MOCK_MODE", raw)
    try:
        assert importlib.reload(config).MOCK_MODE is expected
    finally:
        monkeypatch.delenv("MOCK_MODE", raising=False)
        importlib.reload(config)


def test_evalscript_requests_scl_as_dn():
    """SCL is a class code: Sentinel Hub rejects the whole request if it is asked for in REFLECTANCE."""
    import re
    bands = re.search(r'bands:\s*\[([^\]]*)\]', satellite.EVALSCRIPT).group(1).replace('"', '').split(',')
    units = re.search(r'units:\s*\[([^\]]*)\]', satellite.EVALSCRIPT).group(1).replace('"', '').split(',')
    assert len(bands) == len(units)
    per_band = dict(zip((b.strip() for b in bands), (u.strip() for u in units)))
    assert per_band.pop("SCL") == "DN"
    assert set(per_band.values()) == {"REFLECTANCE"}
