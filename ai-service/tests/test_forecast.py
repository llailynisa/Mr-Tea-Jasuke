from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.forecast import artifacts
from app.main import app

TOKEN = "token-uji-forecast"
MULAI = date(2026, 11, 1)


def _riwayat(hari=14):
    return [
        {
            "date": (MULAI + timedelta(days=i)).isoformat(),
            "usage": [
                {"ingredientId": 1, "usedStock": 100 + i},
                {"ingredientId": 6, "usedStock": 2 + (i % 3)},
            ],
            "shopeeShare": 0.1,
        }
        for i in range(hari)
    ]


def _bahan():
    return [
        {
            "ingredientId": 1,
            "ingredientCode": "BHN-01",
            "currentStock": 2000,
            "minStock": 800,
            "criticalStock": 350,
        },
        {
            "ingredientId": 6,
            "ingredientCode": "BHN-06",
            "currentStock": 10,
            "minStock": 30,
            "criticalStock": 12,
        },
    ]


def _payload(**ubah):
    body = {"targetDate": "2026-11-15", "ingredients": _bahan(), "history": _riwayat()}
    body.update(ubah)
    return body


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_TOKEN", TOKEN)
    return TestClient(app)


def _post(client, body):
    return client.post("/forecast", json=body, headers={"X-Service-Token": TOKEN})


def test_tanpa_token_ditolak(client):
    r = client.post("/forecast", json=_payload())
    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHORIZED"


def test_kontrak_respons_lengkap(client):
    r = _post(client, _payload())
    assert r.status_code == 200
    data = r.json()

    assert data["targetDate"] == "2026-11-15"
    assert data["modelVersion"] == "v1"
    assert data["selectedModel"] == data["metrics"]["name"]
    assert len(data["modelComparison"]) == 4
    assert {m["type"] for m in data["modelComparison"]} == {"BASELINE", "MODEL"}

    prediksi = {item["ingredientCode"]: item for item in data["predictions"]}
    assert set(prediksi) == {"BHN-01", "BHN-06"}
    assert prediksi["BHN-01"]["predictedQty"] == pytest.approx(110.0, abs=0.01)
    for item in data["predictions"]:
        assert item["predictedQty"] >= 0
        assert item["recommendedRestock"] == pytest.approx(
            max(0.0, item["predictedQty"] + item["minStock"] - item["currentStock"]),
            abs=0.01,
        )


def test_tanpa_riwayat_memakai_cadangan(client):
    r = _post(client, _payload(history=[]))
    assert r.status_code == 200
    data = r.json()
    assert data["predictions"]
    assert data["skipped"] == []
    assert any("data latih" in pesan for pesan in data["warnings"])


def test_riwayat_kurang_dari_14_hari_memakai_cadangan(client):
    r = _post(client, _payload(history=_riwayat(5)))
    assert r.status_code == 200
    assert any("kurang dari 14 hari" in pesan for pesan in r.json()["warnings"])


def test_target_mundur_ditolak(client):
    r = _post(client, _payload(targetDate="2026-11-14"))
    assert r.status_code == 422


def test_target_jauh_memberi_warning(client):
    r = _post(client, _payload(targetDate="2026-11-20"))
    assert r.status_code == 200
    assert any("Riwayat terakhir" in pesan for pesan in r.json()["warnings"])


def test_kode_tanpa_model_dilewati(client):
    bahan = _bahan() + [
        {
            "ingredientId": 99,
            "ingredientCode": "BHN-99",
            "currentStock": 10,
            "minStock": 5,
            "criticalStock": 2,
        }
    ]
    riwayat = _riwayat()
    for hari in riwayat:
        hari["usage"].append({"ingredientId": 99, "usedStock": 1})
    r = _post(client, _payload(ingredients=bahan, history=riwayat))
    assert r.status_code == 200
    data = r.json()
    assert {item["ingredientCode"] for item in data["predictions"]} == {"BHN-01", "BHN-06"}
    assert data["skipped"] == [
        {"ingredientId": 99, "ingredientCode": "BHN-99", "reason": "MODEL_NOT_FOUND"}
    ]
    assert any("BHN-99" in pesan for pesan in data["warnings"])


def test_bahan_dengan_riwayat_kurang_14_hari_masuk_skipped(client):
    riwayat = _riwayat()
    for hari in riwayat[:2]:
        hari["usage"] = [usage for usage in hari["usage"] if usage["ingredientId"] != 6]
    r = _post(client, _payload(history=riwayat))
    assert r.status_code == 200
    data = r.json()
    assert {item["ingredientCode"] for item in data["predictions"]} == {"BHN-01"}
    assert data["skipped"] == [
        {"ingredientId": 6, "ingredientCode": "BHN-06", "reason": "INSUFFICIENT_HISTORY"}
    ]


def test_daftar_bahan_kosong_ditolak(client):
    r = _post(client, _payload(ingredients=[]))
    assert r.status_code == 422


def test_openapi_memuat_semua_endpoint_dan_token(client):
    spec = client.get("/openapi.json").json()
    assert {"/health", "/chat", "/forecast", "/risk"} <= set(spec["paths"])
    for path in ("/forecast", "/risk"):
        parameter = [item["name"] for item in spec["paths"][path]["post"].get("parameters", [])]
        assert "x-service-token" in parameter


def test_ringkasan_metrik_dari_artefak():
    baris = list(artifacts.metrik_per_bahan().values())
    ringkasan = {item["name"]: item for item in artifacts.ringkasan_metrik()}

    assert set(ringkasan) == {
        "baseline_ma7",
        "linear_dasar",
        "ridge_t8",
        "terpilih_per_bahan",
    }
    baseline = sum(float(row["mae_ma7"]) for row in baris) / len(baris)
    assert ringkasan["baseline_ma7"]["mae"] == pytest.approx(round(baseline, 2))
    assert ringkasan["terpilih_per_bahan"]["mae"] <= ringkasan["baseline_ma7"]["mae"]
    pilihan = {row["model_terpilih"] for row in baris}
    assert pilihan == {"moving_average_7", "ridge_t8"}
