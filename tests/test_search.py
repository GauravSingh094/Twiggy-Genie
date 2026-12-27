from app import commerce as c
from tests.test_checkout import call, db, orders, rows, user      # rows: test restaurants, created for every test

def find(u, **kw):
    return call(c.search_restaurants, u, **kw)

def test_unsafe_request_says_why():
    r = find(user(allergens=["peanut"]), query="peanut rice")
    assert r["code"] == "NO_RESULTS" and r["hidden"] == {"ALLERGEN_BLOCKED": 1} and "unsafe" in r["message"]

def test_unknown_allergy_gives_a_warning():
    assert "sesame" in find(user(), avoid_allergens=["sesame"])["message"]

def test_allergy_from_search_is_remembered():
    u = user(); find(u, avoid_allergens=["dairy"])
    assert call(c.add_to_cart, u, "DT1")["code"] == "ALLERGEN_BLOCKED"

def test_places_open_now_come_first_and_midnight_works():
    u = user()
    with db() as con:
        con.execute("UPDATE users SET city = 'Mumbai', lat = 19.059, lng = 72.8782 WHERE id = %s", (u,))
    noon, night = [[s["opens_now"] for s in find(u, cuisine="Biryani", limit=10, now=t)["restaurants"]] for t in ("12:00", "01:00")]
    assert noon == [True, True, True, False] and night == [True, False, False, False]

def test_a_place_outside_its_hours_can_still_be_ordered():
    u = user()
    with db() as con:
        con.execute("UPDATE users SET city = 'Mumbai', lat = 19.059, lng = 72.8782 WHERE id = %s", (u,))
    shut = [s for s in find(u, cuisine="Biryani", limit=10, now="01:00")["restaurants"] if not s["opens_now"]][0]
    assert call(c.add_to_cart, u, shut["dishes"][0]["id"])["ok"] and call(c.preview_order, u)["ok"]

def test_plural_and_cuisine_words():
    u = user()
    assert find(u, query="Chinese")["restaurants"][0]["cuisine"] == "Chinese"
    assert find(u, query="aloo parathas")["ok"] and find(u, query="Dosa House 41")["restaurants"][0]["restaurant_id"] == "R041"

def test_status_moves_and_cancel_closes_at_120_seconds():
    u = user(); call(c.add_to_cart, u, "DT500")
    oid = call(c.place_order, u, call(c.preview_order, u)["confirmation_id"])["order_id"]
    def at(seconds):
        with db() as con:
            con.execute("UPDATE orders SET placed_at = now() - make_interval(secs => %s) WHERE id = %s", (seconds, oid))
        return call(c.track_order, u, oid)["orders"][0]
    assert [at(s)["status"] for s in (0, 61, 121, 241, 361)] == ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
    assert len(at(361)["timeline"]) == 5 and call(c.usual, u)["dish_id"] == "DT500"
    at(121); assert call(c.cancel_order, u, oid)["code"] == "CANNOT_CANCEL"
    at(115); assert call(c.cancel_order, u, oid)["code"] == "CANCELLED"
    at(500); assert call(c.track_order, u, oid)["orders"][0]["status"] == "CANCELLED"

def test_two_active_orders_ask_which():
    u = user()
    for _ in range(2):
        call(c.add_to_cart, u, "DT500"); call(c.place_order, u, call(c.preview_order, u)["confirmation_id"])
    assert call(c.track_order, u)["code"] == "CHOOSE_ORDER" and len(orders(u)) == 2
