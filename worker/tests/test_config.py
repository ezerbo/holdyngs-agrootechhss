"""MOCK_MODE parsing: "true" must mean the synthetic scene, not the real Copernicus fetch."""
import importlib

import pytest

import app.config as config


@pytest.fixture(autouse=True)
def _restore_config():
    yield
    importlib.reload(config)   # monkeypatch has restored the env by now


@pytest.mark.parametrize("raw, expected", [
    ("true", True), ("TRUE", True), (" True ", True),
    ("false", False), ("0", False), ("", False),
])
def test_mock_mode_parsing(monkeypatch, raw, expected):
    monkeypatch.setenv("MOCK_MODE", raw)
    assert importlib.reload(config).MOCK_MODE is expected


def test_mock_mode_defaults_on(monkeypatch):
    monkeypatch.delenv("MOCK_MODE", raising=False)
    assert importlib.reload(config).MOCK_MODE is True


def test_copernicus_credentials_have_no_baked_in_defaults(monkeypatch):
    monkeypatch.delenv("COPERNICUS_CLIENT_ID", raising=False)
    monkeypatch.delenv("COPERNICUS_CLIENT_SECRET", raising=False)
    cfg = importlib.reload(config)
    assert cfg.COPERNICUS_CLIENT_ID == ""
    assert cfg.COPERNICUS_CLIENT_SECRET == ""
