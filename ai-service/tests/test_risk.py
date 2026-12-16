from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app

TOKEN = "token-uji-risk"
PEMAKAIAN = [2470, 2150, 1950, 2310, 1910, 2475, 2175, 2830, 3625, 2930, 3425, 2970, 2605, 3295]


def _riwayat():
    return [
        {
            "date": (date(2026, 11, 1) + timedelta(days=i)).isoformat(),
            "usage": [{"ingredientId": 2, "usedStock": nilai}],
            "shopeeShare": 0.1,
        }
        for i, nilai in enumerate(PEMAKAIAN)
    ]


def _payload(stok=1192.3, **ubah):
    body = {
        "targetDate": "2026-11-15",
        "ingredients": [
            {
                "ingredientId": 2,
                "ingredientCode": "BHN-02",
                "currentStock": stok,
                "minStock": 4000,
                "criticalStock": 1500,
            }
        ],
        "history": _riwayat(),
    }
    body.update(ubah)
    return body


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_TOKEN", TOKEN)
    return TestClient(app)


def _post(client, body):
    return client.post("/risk", json=body, headers={"X-Service-Token": TOKEN})


def test_tanpa_token_ditolak(client):
    r = client.post("/risk", json=_payload())
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHORIZED"


def test_kontrak_item_risiko(client):
    r = _post(client, _payload())
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 1
    item = data[0]
    assert item["ingredientId"] == 2
    assert item["ingredientCode"] == "BHN-02"
    assert item["ingredientName"] == "Gula Pasir"
    assert item["riskLevel"] in {"AMAN", "WASPADA", "KRITIS"}
    assert 0 <= item["probability"] <= 1
    assert item["modelVersion"] == "v1"


def test_stok_di_bawah_batas_kritis_berisiko_kritis(client):
    item = _post(client, _payload(stok=1192.3)).json()[0]
    assert item["riskLevel"] == "KRITIS"
    assert item["probability"] == pytest.approx(0.5955, abs=0.01)


def test_stok_habis_berisiko_kritis(client):
    item = _post(client, _payload(stok=0)).json()[0]
    assert item["riskLevel"] == "KRITIS"


def test_stok_melimpah_aman(client):
    item = _post(client, _payload(stok=50000)).json()[0]
    assert item["riskLevel"] == "AMAN"
    assert item["probability"] == pytest.approx(1.0, abs=0.01)


def test_banyak_bahan_dikembalikan_berurutan(client):
    bahan = [
        {
            "ingredientId": 2,
            "ingredientCode": "BHN-02",
            "currentStock": 1192.3,
            "minStock": 4000,
            "criticalStock": 1500,
        },
        {
            "ingredientId": 1,
            "ingredientCode": "BHN-01",
            "currentStock": 2000,
            "minStock": 800,
            "criticalStock": 350,
        },
    ]
    data = _post(client, _payload(ingredients=bahan)).json()
    assert [item["ingredientId"] for item in data] == [2, 1]


def test_tanpa_riwayat_tetap_menjawab(client):
    r = _post(client, _payload(history=[]))
    assert r.status_code == 200
    assert r.json()[0]["riskLevel"] in {"AMAN", "WASPADA", "KRITIS"}


def test_target_mundur_ditolak(client):
    r = _post(client, _payload(targetDate="2026-11-14"))
    assert r.status_code == 422


def test_bahan_kosong_ditolak(client):
    r = _post(client, _payload(ingredients=[]))
    assert r.status_code == 422
