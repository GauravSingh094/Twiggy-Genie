import json, os
import psycopg
from dotenv import load_dotenv

R_COLS = ["id", "name", "city", "cuisine", "lat", "lng", "rating", "open_hours", "is_open", "price_band"]
D_COLS = ["id", "restaurant_id", "name", "veg_type", "jain_friendly", "spice_level", "allergens", "price", "prep_minutes", "rating"]

def load(cur, table, cols, path):
    rows = json.load(open(path, encoding="utf-8"))
    marks = ",".join(["%s"] * len(cols))
    updates = ",".join(f"{c}=EXCLUDED.{c}" for c in cols[1:])
    sql = f"INSERT INTO {table} ({','.join(cols)}) VALUES ({marks}) ON CONFLICT (id) DO UPDATE SET {updates}"
    cur.executemany(sql, [[r[c] for c in cols] for r in rows])

def suspicious(path):
    """Ids whose description is not exactly the normal sentence. The text is reported, never stored."""
    rows = json.load(open(path, encoding="utf-8"))
    return [r["id"] for r in rows if r["description"] != f"{r['cuisine']} favourites in {r['city']}, cooked fresh."]

if __name__ == "__main__":
    load_dotenv()
    with psycopg.connect(os.environ["DATABASE_URL"]) as con, con.cursor() as cur:
        if not cur.execute("SELECT to_regclass('users')").fetchone()[0]:
            cur.execute(open("schema.sql", encoding="utf-8").read())     # first run only
        load(cur, "restaurants", R_COLS, "data/restaurants.json")
        load(cur, "dishes", D_COLS, "data/dishes.json")
        n = [cur.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in ("restaurants", "dishes")]
        assert n == [120, 3000], n
        print("Seeded", n)
        print("Suspicious descriptions, not imported:", suspicious("data/restaurants.json"))
