import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db, logic

STATIC = Path(__file__).parent / "static"
Meal = Literal["comida", "cena"]
Unit = Literal["", "g", "kg", "ml", "L", "ud", "cda", "cdta"]


class Name(BaseModel):
    name: str


class Product(BaseModel):
    name: str
    brand: str = Field("", max_length=60)
    category: str = Field("", max_length=40)
    amount: float | None = Field(None, gt=0, le=100000)
    unit: Unit = ""


class Who(BaseModel):
    person_id: int | None = None


class Entry(Who):
    qty: int | None = Field(None, ge=1, le=99)


class Plate(BaseModel):
    name: str | None = None
    servings: int | None = Field(None, ge=1, le=12)


class Ingredient(BaseModel):
    amount: float | None = Field(None, gt=0, le=100000)
    unit: Unit = ""


class IngredientState(Who):
    state: Literal["falta", "lista", "casa"]


class Slot(Who):
    plate_id: int | None = None
    special: Literal["fuera", "sobras"] | None = None
    add_missing: bool = False


class Move(BaseModel):
    from_day: date
    from_meal: Meal
    to_day: date
    to_meal: Meal


class Pair(BaseModel):
    keep: int
    drop: int


async def daily_backup():
    while True:
        try:
            await asyncio.to_thread(db.backup, logic.today().isoformat())
        except Exception:
            logging.getLogger("uvicorn.error").exception("No se pudo hacer la copia diaria")
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(_):
    db.init()
    task = asyncio.create_task(daily_backup())
    yield
    task.cancel()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/api/version")
def version():
    with db.tx(write=False) as con:
        return {"version": con.execute("SELECT version FROM meta").fetchone()[0],
                "today": logic.today().isoformat()}


@app.get("/api/state")
def state():
    with db.tx(write=False) as con:
        return logic.state(con)


# ---------- personas ----------

@app.post("/api/people")
def add_person(body: Name):
    name = logic.clean(body.name)
    with db.tx() as con:
        for p in con.execute("SELECT id, name FROM person WHERE deleted=0"):
            if logic.norm(p["name"]) == logic.norm(name):
                return {"id": p["id"]}
        color = con.execute("SELECT COUNT(*) FROM person").fetchone()[0]
        return {"id": con.execute("INSERT INTO person(name, color, last_seen) VALUES(?,?,?)",
                                  (name, color, logic.stamp())).lastrowid}


@app.patch("/api/people/{id_}")
def rename_person(id_: int, body: Name):
    with db.tx() as con:
        logic.get(con, "person", id_)
        con.execute("UPDATE person SET name=? WHERE id=?", (logic.clean(body.name), id_))


@app.delete("/api/people/{id_}")
def delete_person(id_: int):
    with db.tx() as con:
        con.execute("UPDATE person SET deleted=1 WHERE id=?", (id_,))


@app.post("/api/people/{id_}/seen")
def seen(id_: int):
    with db.tx() as con:
        con.execute("UPDATE person SET last_seen=? WHERE id=?", (logic.stamp(), id_))


# ---------- productos y lista ----------

@app.post("/api/products")
def add_product(body: Name):
    with db.tx() as con:
        return {"id": logic.find_or_create_product(con, body.name)}


@app.patch("/api/products/{id_}")
def edit_product(id_: int, body: Product):
    name = logic.clean(body.name)
    with db.tx() as con:
        logic.get(con, "product", id_)
        if con.execute("SELECT 1 FROM product WHERE key=? AND deleted=0 AND id<>?",
                       (logic.norm(name), id_)).fetchone():
            raise HTTPException(409, "Ya hay un producto con ese nombre")
        con.execute("UPDATE product SET name=?, key=?, brand=?, category=?, amount=?, unit=? WHERE id=?",
                    (name, logic.norm(name), body.brand.strip(), body.category.strip(), body.amount,
                     body.unit if body.amount else "", id_))


@app.delete("/api/products/{id_}")
def delete_product(id_: int):
    with db.tx() as con:
        logic.delete_product(con, id_)


@app.put("/api/list/{pid}")
def put_entry(pid: int, body: Entry):
    with db.tx() as con:
        logic.put_entry(con, pid, body.qty, body.person_id)


@app.delete("/api/list/{pid}")
def delete_entry(pid: int):
    with db.tx() as con:
        con.execute("DELETE FROM entry WHERE product_id=?", (pid,))


@app.post("/api/list/{pid}/buy")
def buy(pid: int, body: Who):
    with db.tx() as con:
        return {"purchase_id": logic.buy(con, pid, body.person_id)}


@app.post("/api/purchases/{id_}/undo")
def undo(id_: int):
    with db.tx() as con:
        logic.undo_purchase(con, id_)


# ---------- platos ----------

@app.post("/api/plates")
def add_plate(body: Name):
    name = logic.clean(body.name)
    with db.tx() as con:
        row = con.execute("SELECT id FROM plate WHERE key=? AND deleted=0", (logic.norm(name),)).fetchone()
        if row:
            return {"id": row["id"]}
        return {"id": con.execute("INSERT INTO plate(name, key) VALUES(?,?)", (name, logic.norm(name))).lastrowid}


@app.patch("/api/plates/{id_}")
def edit_plate(id_: int, body: Plate):
    with db.tx() as con:
        logic.get(con, "plate", id_)
        if body.name is not None:
            name = logic.clean(body.name)
            con.execute("UPDATE plate SET name=?, key=? WHERE id=?", (name, logic.norm(name), id_))
        if body.servings:
            con.execute("UPDATE plate SET servings=? WHERE id=?", (body.servings, id_))


@app.delete("/api/plates/{id_}")
def delete_plate(id_: int):
    with db.tx() as con:
        con.execute("UPDATE plate SET deleted=1 WHERE id=?", (id_,))
        con.execute("DELETE FROM slot WHERE plate_id=?", (id_,))


@app.put("/api/plates/{id_}/ingredients/{pid}")
def put_ingredient(id_: int, pid: int, body: Ingredient):
    with db.tx() as con:
        plate = logic.get(con, "plate", id_)
        logic.get(con, "product", pid)
        per = body.amount / plate["servings"] if body.amount else None
        con.execute("INSERT INTO ingredient VALUES(?,?,?,?) ON CONFLICT(plate_id, product_id)"
                    " DO UPDATE SET per_serving=excluded.per_serving, unit=excluded.unit",
                    (id_, pid, per, body.unit if body.amount else ""))


@app.delete("/api/plates/{id_}/ingredients/{pid}")
def delete_ingredient(id_: int, pid: int):
    with db.tx() as con:
        con.execute("DELETE FROM ingredient WHERE plate_id=? AND product_id=?", (id_, pid))


@app.post("/api/ingredients/{pid}/state")
def ingredient_state(pid: int, body: IngredientState):
    with db.tx() as con:
        logic.set_ingredient_state(con, pid, body.state, body.person_id)


# ---------- menús ----------

@app.post("/api/slots/move")
def move_slot(body: Move):
    """Mueve un plato; si el destino está ocupado, se intercambian."""
    src, dst = (body.from_day.isoformat(), body.from_meal), (body.to_day.isoformat(), body.to_meal)
    with db.tx() as con:
        a = con.execute("SELECT * FROM slot WHERE day=? AND meal=?", src).fetchone()
        b = con.execute("SELECT * FROM slot WHERE day=? AND meal=?", dst).fetchone()
        if not a:
            raise HTTPException(404, "Ese hueco ya está vacío")
        con.execute("DELETE FROM slot WHERE day=? AND meal=?", src)
        con.execute("INSERT OR REPLACE INTO slot VALUES(?,?,?,?)", (*dst, a["plate_id"], a["special"]))
        if b and src != dst:
            con.execute("INSERT INTO slot VALUES(?,?,?,?)", (*src, b["plate_id"], b["special"]))


@app.put("/api/slots/{day}/{meal}")
def put_slot(day: date, meal: Meal, body: Slot):
    if bool(body.plate_id) == bool(body.special):
        raise HTTPException(422, "Plato o especial, uno de los dos")
    with db.tx() as con:
        if body.plate_id:
            logic.get(con, "plate", body.plate_id)
        con.execute("INSERT OR REPLACE INTO slot VALUES(?,?,?,?)",
                    (day.isoformat(), meal, body.plate_id, body.special))
        added = 0
        if body.add_missing and body.plate_id and day >= logic.today():
            added = logic.add_missing(con, [{"plate_id": body.plate_id, "day": day.isoformat()}], body.person_id)
        return {"added": added}


@app.delete("/api/slots/{day}/{meal}")
def delete_slot(day: date, meal: Meal):
    with db.tx() as con:
        con.execute("DELETE FROM slot WHERE day=? AND meal=?", (day.isoformat(), meal))


@app.post("/api/week/{monday}/buy-missing")
def buy_missing(monday: date, body: Who):
    with db.tx() as con:
        return {"added": logic.add_missing(con, logic.upcoming(con, logic.monday_of(monday)), body.person_id)}


@app.post("/api/week/{monday}/repeat")
def repeat(monday: date):
    with db.tx() as con:
        return {"filled": logic.repeat_week(con, logic.monday_of(monday))}


# ---------- duplicados ----------

@app.post("/api/duplicates/merge")
def merge(body: Pair):
    with db.tx() as con:
        logic.merge(con, body.keep, body.drop)


@app.post("/api/duplicates/distinct")
def distinct(body: Pair):
    with db.tx() as con:
        con.execute("INSERT OR IGNORE INTO distinct_pair VALUES(?,?)", sorted((body.keep, body.drop)))


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")


app.mount("/static", StaticFiles(directory=STATIC), name="static")
