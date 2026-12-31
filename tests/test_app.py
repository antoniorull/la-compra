from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import db, logic
from app.main import app


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA_DIR", tmp_path)
    with TestClient(app) as client:
        yield client


def product(api, name):
    return api.post("/api/products", json={"name": name}).json()["id"]


def get(api, pid):
    return next(p for p in api.get("/api/state").json()["products"] if p["id"] == pid)


def test_same_name_is_reused(api):
    assert product(api, "plátanos") == product(api, "  PLATANOS ")
    assert product(api, "Piña") != product(api, "Pina")


def test_buy_undo_and_double_tap(api):
    ana = api.post("/api/people", json={"name": "ana"}).json()["id"]
    milk = product(api, "Leche")
    api.put(f"/api/list/{milk}", json={"qty": 6, "person_id": ana})
    api.put(f"/api/list/{milk}", json={"person_id": ana})  # otro móvil: no pisa la cantidad
    bought = api.post(f"/api/list/{milk}/buy", json={"person_id": ana}).json()["purchase_id"]
    assert api.post(f"/api/list/{milk}/buy", json={}).json()["purchase_id"] is None
    assert get(api, milk)["uses"] == 1 and get(api, milk)["state"] == "casa"
    api.post(f"/api/purchases/{bought}/undo")
    state = api.get("/api/state").json()
    assert state["list"][0]["qty"] == 6 and get(api, milk)["uses"] == 0


def test_at_home_expires_and_manual_mark(api, monkeypatch):
    rice = product(api, "Arroz")
    api.put(f"/api/list/{rice}", json={})
    api.post(f"/api/list/{rice}/buy", json={})
    real = logic.now()
    monkeypatch.setattr(logic, "now", lambda: real + timedelta(days=13))
    assert get(api, rice)["state"] == "casa"
    monkeypatch.setattr(logic, "now", lambda: real + timedelta(days=14))
    assert get(api, rice)["state"] == "falta"
    api.post(f"/api/ingredients/{rice}/state", json={"state": "casa"})
    assert get(api, rice)["state"] == "casa"
    api.post(f"/api/ingredients/{rice}/state", json={"state": "falta"})
    assert get(api, rice)["state"] == "falta"
    api.post(f"/api/ingredients/{rice}/state", json={"state": "lista"})
    assert get(api, rice)["state"] == "lista"


def test_menu_buys_missing_and_repeats(api):
    eggs, potato = product(api, "Huevos"), product(api, "Patatas")
    api.post(f"/api/ingredients/{eggs}/state", json={"state": "casa"})
    plate = api.post("/api/plates", json={"name": "Tortilla"}).json()["id"]
    for pid in (eggs, potato):
        api.put(f"/api/plates/{plate}/ingredients/{pid}", json={"amount": 8, "unit": "ud"})
    monday = logic.monday_of(logic.today()) + timedelta(days=7)
    api.put(f"/api/slots/{monday}/cena", json={"plate_id": plate})
    assert api.post(f"/api/week/{monday}/buy-missing", json={}).json()["added"] == 1
    entry = api.get("/api/state").json()["list"][0]
    assert (entry["product_id"], entry["plate_id"]) == (potato, plate)
    following = monday + timedelta(days=7)
    assert api.post(f"/api/week/{following}/repeat").json()["filled"] == 1
    assert api.post(f"/api/week/{following}/repeat").json()["filled"] == 0
    assert api.get("/api/state").json()["plates"][0]["ingredients"][0]["per_serving"] == 2


def test_move_swaps(api):
    a = api.post("/api/plates", json={"name": "A"}).json()["id"]
    day = logic.today()
    api.put(f"/api/slots/{day}/comida", json={"plate_id": a})
    api.put(f"/api/slots/{day}/cena", json={"special": "fuera"})
    api.post("/api/slots/move", json={"from_day": str(day), "from_meal": "comida",
                                      "to_day": str(day), "to_meal": "cena"})
    slots = {s["meal"]: s for s in api.get("/api/state").json()["slots"]}
    assert slots["cena"]["plate_id"] == a and slots["comida"]["special"] == "fuera"


def test_duplicates_merge(api):
    full, short = product(api, "Leche semidesnatada"), product(api, "leche semi")
    product(api, "Arroz"), product(api, "Arroz redondo")
    for pid in (full, full, short):
        api.put(f"/api/list/{pid}", json={})
        api.post(f"/api/list/{pid}/buy", json={})
    assert api.get("/api/state").json()["duplicates"] == [{"keep": full, "drop": short}]
    api.post("/api/duplicates/merge", json={"keep": full, "drop": short})
    assert get(api, full)["uses"] == 3
    assert api.get("/api/state").json()["duplicates"] == []


def test_rename_clash_and_delete(api):
    a, b = product(api, "Pan"), product(api, "Sal")
    assert api.patch(f"/api/products/{b}", json={"name": "pan"}).status_code == 409
    api.delete(f"/api/products/{a}")
    assert product(api, "Pan") != a


def test_backup(api, tmp_path, monkeypatch):
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path / "c"))
    for n in range(1, 17):
        db.backup(f"2027-01-{n:02}")
    assert len(list((tmp_path / "c").glob("compra-*.db"))) == 14
