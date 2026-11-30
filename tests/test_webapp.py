"""Smoke tests for the local demo page's API (webapp/server.py)."""

import os
import sys

import pytest

pytest.importorskip("flask")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "webapp"))

from server import app  # noqa: E402


@pytest.fixture
def client():
    return app.test_client()


def test_label_scam_example(client):
    res = client.post("/api/label", json={
        "text": "Send 0.1 ETH to 0x52908400098527886E0F7030069857D2E4169EE7 and we return 0.2 ETH.",
        "handle": "promo.bsky.social", "age_days": 3})
    data = res.get_json()
    assert res.status_code == 200
    assert data["label"] == "crypto-scam"
    assert any(s["name"] == "send_to_receive" and s["hard"] for s in data["signals"])


def test_label_warning_is_unlabeled_with_raised_bar(client):
    data = client.post("/api/label", json={
        "text": "Beware of scammers promising large airdrops if you send them crypto first.",
        "age_days": 900}).get_json()
    assert data["label"] == "none"
    assert data["contested"] and data["threshold"] == 5.0


def test_label_rejects_empty_and_bad_age(client):
    assert client.post("/api/label", json={"text": "  "}).status_code == 400
    assert client.post("/api/label", json={"text": "airdrop", "age_days": "x"}).status_code == 400


def test_evaluate_rejects_unknown_split(client):
    assert client.get("/api/evaluate?split=nope").status_code == 400


def test_index_served(client):
    res = client.get("/")
    assert res.status_code == 200 and b"Crypto-scam labeler" in res.data
