"""Reglas de la compra y los menús. Todo recibe una conexión dentro de una transacción."""
import os
import unicodedata
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from zoneinfo import ZoneInfo

from fastapi import HTTPException

TZ = ZoneInfo(os.environ.get("TZ", "Europe/Madrid"))
DEFAULT_DAYS_AT_HOME = 14
MEALS = ("comida", "cena")


def now() -> datetime:
    return datetime.now(TZ)


def today() -> date:
    return now().date()


def stamp() -> str:
    return now().isoformat(timespec="seconds")


def day_of(ts: str) -> date:
    return date.fromisoformat(ts[:10])


def clean(text: str) -> str:
    text = " ".join(text.split())[:80]
    if not text:
        raise HTTPException(422, "Falta el nombre")
    return text[0].upper() + text[1:]


def norm(text: str) -> str:
    flat = unicodedata.normalize("NFD", text.lower().replace("ñ", "\0"))
    return " ".join("".join(c for c in flat if not unicodedata.combining(c)).split()).replace("\0", "ñ")


def get(con, table: str, id_: int):
    row = con.execute(f"SELECT * FROM {table} WHERE id=? AND deleted=0", (id_,)).fetchone()
    if not row:
        raise HTTPException(404, "Ya no existe")
    return row


# ---------- productos y lista ----------

def find_or_create_product(con, name: str) -> int:
    name = clean(name)
    row = con.execute("SELECT id FROM product WHERE key=? AND deleted=0", (norm(name),)).fetchone()
    if row:
        return row["id"]
    return con.execute("INSERT INTO product(name, key) VALUES(?,?)", (name, norm(name))).lastrowid


def put_entry(con, pid: int, qty=None, person=None, plate=None, day=None) -> None:
    """Apunta el producto. Si ya estaba, solo cambia la cantidad (si se indica)."""
    get(con, "product", pid)
    if con.execute("SELECT 1 FROM entry WHERE product_id=?", (pid,)).fetchone():
        if qty is not None:
            con.execute("UPDATE entry SET qty=? WHERE product_id=?", (qty, pid))
        return
    con.execute("INSERT INTO entry VALUES(?,?,?,?,?,?)", (pid, qty or 1, person, stamp(), plate, day))


def buy(con, pid: int, person) -> int | None:
    e = con.execute("SELECT * FROM entry WHERE product_id=?", (pid,)).fetchone()
    if not e:
        return None
    purchase = con.execute(
        "INSERT INTO purchase(product_id, qty, person_id, at, added_by, added_at, plate_id, plate_day)"
        " VALUES(?,?,?,?,?,?,?,?)",
        (pid, e["qty"], person, stamp(), e["person_id"], e["added_at"], e["plate_id"], e["plate_day"]),
    ).lastrowid
    con.execute("DELETE FROM entry WHERE product_id=?", (pid,))
    return purchase


def undo_purchase(con, purchase_id: int) -> None:
    p = con.execute("SELECT * FROM purchase WHERE id=?", (purchase_id,)).fetchone()
    if not p:
        return
    con.execute("INSERT OR IGNORE INTO entry VALUES(?,?,?,?,?,?)",
                (p["product_id"], p["qty"], p["added_by"], p["added_at"], p["plate_id"], p["plate_day"]))
    con.execute("DELETE FROM purchase WHERE id=?", (purchase_id,))


def delete_product(con, pid: int) -> None:
    get(con, "product", pid)
    con.execute("DELETE FROM entry WHERE product_id=?", (pid,))
    con.execute("DELETE FROM ingredient WHERE product_id=?", (pid,))
    con.execute("UPDATE product SET deleted=1 WHERE id=?", (pid,))


def history(con) -> dict:
    """Por producto: veces comprado, última compra y días habituales entre compras."""
    days: dict[int, list[date]] = {}
    for r in con.execute("SELECT product_id, at FROM purchase ORDER BY at"):
        days.setdefault(r["product_id"], []).append(day_of(r["at"]))
    out = {}
    for pid, ds in days.items():
        unique = sorted(set(ds))
        every = round((unique[-1] - unique[0]).days / (len(unique) - 1)) if len(unique) > 1 else None
        out[pid] = {"uses": len(ds), "last": unique[-1], "every": every}
    return out


def ingredient_state(product, in_list: bool, hist: dict | None) -> str:
    if in_list:
        return "lista"
    last = bought = hist["last"] if hist else None
    if product["mark"]:
        marked = day_of(product["mark_at"])
        # La marca manual manda salvo que haya una compra posterior.
        if bought is None or marked >= bought:
            if product["mark"] == "falta":
                return "falta"
            last = marked
    if last is None:
        return "falta"
    lasts = (hist and hist["every"]) or DEFAULT_DAYS_AT_HOME
    return "casa" if (today() - last).days < lasts else "falta"


def set_mark(con, pid: int, mark: str | None) -> None:
    con.execute("UPDATE product SET mark=?, mark_at=? WHERE id=?", (mark, stamp() if mark else None, pid))


def set_ingredient_state(con, pid: int, state: str, person) -> None:
    get(con, "product", pid)
    if state == "lista":
        set_mark(con, pid, None)
        put_entry(con, pid, person=person)
    else:
        con.execute("DELETE FROM entry WHERE product_id=?", (pid,))
        set_mark(con, pid, state)


def states(con) -> dict[int, str]:
    hist = history(con)
    listed = {r[0] for r in con.execute("SELECT product_id FROM entry")}
    return {p["id"]: ingredient_state(p, p["id"] in listed, hist.get(p["id"]))
            for p in con.execute("SELECT * FROM product WHERE deleted=0")}


# ---------- menús ----------

def monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


def add_missing(con, slots, person) -> int:
    """Apunta lo que falta para los platos dados (filas de slot, en orden de fecha)."""
    current = states(con)
    added = 0
    for s in slots:
        for i in con.execute("SELECT product_id FROM ingredient WHERE plate_id=?", (s["plate_id"],)).fetchall():
            pid = i["product_id"]
            if current.get(pid) == "falta":
                put_entry(con, pid, person=person, plate=s["plate_id"], day=s["day"])
                current[pid] = "lista"
                added += 1
    return added


def upcoming(con, monday: date):
    """Platos de la semana que aún no han pasado."""
    start = max(monday, today())
    return con.execute(
        "SELECT * FROM slot WHERE plate_id IS NOT NULL AND day>=? AND day<=? ORDER BY day, meal DESC",
        (start.isoformat(), (monday + timedelta(days=6)).isoformat()),
    ).fetchall()


def repeat_week(con, monday: date) -> int:
    """Rellena los huecos vacíos (desde hoy) con lo de la semana anterior."""
    filled = 0
    prev = monday - timedelta(days=7)
    rows = con.execute("SELECT * FROM slot WHERE day>=? AND day<?", (prev.isoformat(), monday.isoformat()))
    for s in rows.fetchall():
        target = date.fromisoformat(s["day"]) + timedelta(days=7)
        if target < today():
            continue
        filled += con.execute("INSERT OR IGNORE INTO slot VALUES(?,?,?,?)",
                              (target.isoformat(), s["meal"], s["plate_id"], s["special"])).rowcount
    return filled


# ---------- arreglos ----------

def similar(a: str, b: str) -> bool:
    ta, tb = a.split(), b.split()
    if len(ta) != len(tb):
        return False
    abbreviated = all(x == y or (min(len(x), len(y)) >= 3 and (x.startswith(y) or y.startswith(x)))
                      for x, y in zip(ta, tb))
    return abbreviated or SequenceMatcher(None, a, b).ratio() >= 0.87


def duplicates(con, hist: dict) -> list[dict]:
    products = con.execute("SELECT id, key FROM product WHERE deleted=0 ORDER BY id").fetchall()
    skip = {(r["a"], r["b"]) for r in con.execute("SELECT * FROM distinct_pair")}
    pairs = []
    for n, a in enumerate(products):
        for b in products[n + 1:]:
            if (a["id"], b["id"]) not in skip and similar(a["key"], b["key"]):
                # Primero el que más se ha comprado: es el que se conserva.
                pair = sorted((a["id"], b["id"]), key=lambda i: -hist.get(i, {}).get("uses", 0))
                pairs.append({"keep": pair[0], "drop": pair[1]})
    return pairs


def merge(con, keep: int, drop: int) -> None:
    if keep == drop:
        raise HTTPException(422, "Es el mismo producto")
    k, d = get(con, "product", keep), get(con, "product", drop)
    con.execute("UPDATE purchase SET product_id=? WHERE product_id=?", (keep, drop))
    con.execute("UPDATE OR IGNORE entry SET product_id=? WHERE product_id=?", (keep, drop))
    con.execute("UPDATE OR IGNORE ingredient SET product_id=? WHERE product_id=?", (keep, drop))
    delete_product(con, drop)
    con.execute("UPDATE product SET brand=?, category=?, amount=?, unit=? WHERE id=?",
                (k["brand"] or d["brand"], k["category"] or d["category"],
                 k["amount"] if k["amount"] else d["amount"], k["unit"] if k["amount"] else d["unit"], keep))


# ---------- estado completo ----------

def state(con) -> dict:
    hist = history(con)
    entries = {r["product_id"]: dict(r) for r in con.execute("SELECT * FROM entry ORDER BY added_at, rowid")}
    products = []
    for p in con.execute("SELECT * FROM product WHERE deleted=0"):
        h = hist.get(p["id"])
        products.append({
            **{k: p[k] for k in ("id", "name", "brand", "category", "amount", "unit")},
            "uses": h["uses"] if h else 0,
            "ago": (today() - h["last"]).days if h else None,
            "every": h["every"] if h else None,
            "state": ingredient_state(p, p["id"] in entries, h),
        })
    last_bought = {r["product_id"]: r["at"] for r in con.execute("SELECT product_id, MAX(at) AS at FROM purchase GROUP BY product_id")}
    for p in products:
        p["bought_at"] = last_bought.get(p["id"])
    plates = []
    for pl in con.execute("SELECT id, name, servings FROM plate WHERE deleted=0"):
        ings = [dict(r) for r in con.execute(
            "SELECT product_id, per_serving, unit FROM ingredient WHERE plate_id=? ORDER BY rowid", (pl["id"],))]
        last = con.execute("SELECT MAX(day) FROM slot WHERE plate_id=? AND day<?",
                           (pl["id"], today().isoformat())).fetchone()[0]
        uses = con.execute("SELECT COUNT(*) FROM slot WHERE plate_id=?", (pl["id"],)).fetchone()[0]
        plates.append({**dict(pl), "ingredients": ings, "uses": uses,
                       "ago": (today() - date.fromisoformat(last)).days if last else None})
    since = (monday_of(today()) - timedelta(weeks=8)).isoformat()
    return {
        "version": con.execute("SELECT version FROM meta").fetchone()[0],
        "today": today().isoformat(),
        # Incluye las personas borradas: su nombre sigue en lo que apuntaron.
        "people": [{**dict(r), "seen_ago": (today() - day_of(r["last_seen"])).days}
                   for r in con.execute("SELECT * FROM person ORDER BY id")],
        "products": products,
        "list": list(entries.values()),
        "plates": plates,
        "slots": [dict(r) for r in con.execute("SELECT * FROM slot WHERE day>=?", (since,))],
        "duplicates": duplicates(con, hist),
    }
