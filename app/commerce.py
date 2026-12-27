"""Cart and checkout. Every function runs inside one transaction and locks the cart FIRST,
so two calls for the same user always wait for each other and can never deadlock.
Refusals are returned, not raised, so a restriction said in chat is saved even when the call is refused."""
import difflib, hashlib, json, re, secrets
from collections import Counter
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from app.rules import ALLERGENS, STAGES, block_reason, clean_allergens, opens_now, order_status, stricter, travel_minutes

BIG_ORDER = 2000
DISH = """SELECT d.*, r.city, r.is_open, r.lat, r.lng FROM dishes d
          JOIN restaurants r ON r.id = d.restaurant_id WHERE d.id = %s FOR SHARE"""

def no(code, message, **extra):
    return {"ok": False, "code": code, "message": message, **extra}

def lock_cart(con, user_id, avoid_allergens=(), diet=None, max_total=None):
    """Lock the cart and save any new limits. Limits only get stricter, except max_total (latest wins)."""
    con.execute("SELECT 1 FROM carts WHERE user_id = %s FOR UPDATE", (user_id,))
    # forget old chat limits if the cart has been empty and unused for 2 hours
    con.execute("""UPDATE carts SET avoid_allergens='{}', diet=NULL, max_total=NULL WHERE user_id = %s
                   AND updated_at < now() - interval '2 hours'
                   AND NOT EXISTS (SELECT 1 FROM cart_items WHERE user_id = carts.user_id)""", (user_id,))
    cart = con.execute("SELECT * FROM carts WHERE user_id = %s", (user_id,)).fetchone()
    avoid = sorted(set(cart["avoid_allergens"]) | set(clean_allergens(avoid_allergens)))
    return con.execute(
        "UPDATE carts SET avoid_allergens=%s, diet=%s, max_total=%s, updated_at=now() WHERE user_id=%s RETURNING *",
        (avoid, stricter(cart["diet"], diet), max_total or cart["max_total"], user_id)).fetchone()

def load(con, user_id, cart):
    user = con.execute("SELECT * FROM users WHERE id = %s FOR SHARE", (user_id,)).fetchone()
    rows = con.execute("SELECT dish_id, quantity FROM cart_items WHERE user_id = %s ORDER BY dish_id", (user_id,)).fetchall()
    items = [{**con.execute(DISH, (r["dish_id"],)).fetchone(), "quantity": r["quantity"]} for r in rows]
    diets = [d for d in (user["diet"], cart["diet"]) if d]
    allergens = sorted(set(user["allergens"]) | set(cart["avoid_allergens"]))
    return user, items, diets, allergens

def problem(dish, user, diets, allergens):
    if dish["city"] != user["city"]:
        return no("OUT_OF_AREA", f"{dish['name']} is not sold in {user['city']}.")
    if not dish["is_open"]:
        return no("RESTAURANT_CLOSED", "This restaurant is closed. Search for another one.")
    reason = block_reason(dish, diets, allergens)
    if reason:
        return no(reason, f"{dish['name']} does not fit the user's diet or allergies. Offer a safe dish.")

def lines(items):
    return [{"dish_id": i["id"], "name": i["name"], "price": i["price"], "quantity": i["quantity"]} for i in items]

def total_of(items):
    return sum(i["price"] * i["quantity"] for i in items)

def add_to_cart(con, user_id, dish_id, quantity=None, mode="add", replace_dish_id=None,
                replace_cart=False, avoid_allergens=(), diet=None, max_total=None):
    cart = lock_cart(con, user_id, avoid_allergens, diet, max_total)
    user, items, diets, allergens = load(con, user_id, cart)
    dish = con.execute(DISH, (dish_id,)).fetchone()
    if not dish:
        return no("NOT_FOUND", "No such dish. Search again.")
    new = {i["id"]: i for i in items}
    if replace_dish_id:
        old = new.pop(replace_dish_id, None)
        if not old:
            return no("NOT_FOUND", "The dish to replace is not in the cart.")
        quantity = quantity or old["quantity"]
    quantity = 1 if quantity is None else quantity
    if quantity == 0 and mode == "set":
        new.pop(dish_id, None)
    else:
        bad = problem(dish, user, diets, allergens)
        if bad:
            return bad
        if any(i["restaurant_id"] != dish["restaurant_id"] for i in new.values()):
            if not replace_cart:
                return no("DIFFERENT_RESTAURANT", "The cart has another restaurant. Ask before replacing it.")
            new = {}
        asked = quantity
        if mode == "add" and dish_id in new:
            quantity += new[dish_id]["quantity"]
        if asked < 1 or quantity > 50:
            return no("BAD_QUANTITY", "Quantity must be 1 to 50.")
        new[dish_id] = {**dish, "quantity": quantity}
        if cart["max_total"] and total_of(new.values()) > cart["max_total"]:
            return no("MAX_TOTAL_EXCEEDED", f"Total would be {total_of(new.values())}, over the limit of {cart['max_total']}.")
    con.execute("DELETE FROM cart_items WHERE user_id = %s", (user_id,))
    for i in new.values():
        con.execute("INSERT INTO cart_items VALUES (%s, %s, %s)", (user_id, i["id"], i["quantity"]))
    if not new:
        clear_limits(con, user_id)
    conflicts = [i["name"] for i in new.values() if problem(i, user, diets, allergens)]
    return {"ok": True, "code": "OK", "message": "Cart updated.", "items": lines(new.values()),
            "total": total_of(new.values()), "conflicts": conflicts}

def empty_cart(con, user_id):
    lock_cart(con, user_id)
    con.execute("DELETE FROM cart_items WHERE user_id = %s", (user_id,))
    clear_limits(con, user_id)

def clear_limits(con, user_id):
    con.execute("UPDATE carts SET avoid_allergens='{}', diet=NULL, max_total=NULL WHERE user_id=%s", (user_id,))

def cart_hash(user, items, diets, allergens, cart):
    data = [[(i["id"], i["quantity"], i["price"]) for i in items], user["address"], user["lat"], user["lng"],
            diets, allergens, cart["max_total"]]
    return hashlib.sha256(json.dumps(data).encode()).hexdigest()

def check_cart(cart, user, items, diets, allergens):
    if not items:
        return no("CART_EMPTY", "The cart is empty.")
    for i in items:
        bad = problem(i, user, diets, allergens)
        if bad:
            return bad
    if cart["max_total"] and total_of(items) > cart["max_total"]:
        return no("MAX_TOTAL_EXCEEDED", f"Total is {total_of(items)}, over the limit of {cart['max_total']}.")

def reasons(total, user):
    out = ["ABOVE_2000"] if total > BIG_ORDER else []
    return out + (["OVER_BUDGET"] if user["budget"] and total > user["budget"] else [])

def preview_order(con, user_id, avoid_allergens=(), diet=None, max_total=None):
    cart = lock_cart(con, user_id, avoid_allergens, diet, max_total)
    user, items, diets, allergens = load(con, user_id, cart)
    bad = check_cart(cart, user, items, diets, allergens)
    # only the newest preview may be used, so an old one can never order a refilled cart
    con.execute("UPDATE confirmations SET expires_at = now() WHERE user_id = %s AND used_at IS NULL", (user_id,))
    if bad:
        return bad
    total, first = total_of(items), items[0]
    eta = max(i["prep_minutes"] for i in items) + travel_minutes(user["lat"], user["lng"], first["lat"], first["lng"])
    cid = secrets.token_urlsafe(16)
    con.execute("INSERT INTO confirmations (id, user_id, cart_hash, total, expires_at) VALUES (%s,%s,%s,%s, now() + interval '10 minutes')",
                (cid, user_id, cart_hash(user, items, diets, allergens, cart), total))
    return {"ok": True, "code": "OK", "message": "Show this to the user and wait for a clear yes.", "confirmation_id": cid,
            "total": total, "eta_minutes": eta, "address": user["address"], "items": lines(items),
            "reasons": reasons(total, user)}

def place_order(con, user_id, confirmation_id, second_confirmation=False):
    cart = lock_cart(con, user_id)
    conf = con.execute("SELECT *, expires_at <= now() AS expired FROM confirmations WHERE id=%s AND user_id=%s FOR UPDATE",
                       (confirmation_id, user_id)).fetchone()
    if conf and conf["used_at"]:
        order = con.execute("SELECT id FROM orders WHERE confirmation_id = %s", (confirmation_id,)).fetchone()
        return no("ALREADY_PLACED", "This was already ordered. Do not order again.", order_id=order["id"])
    if not conf or conf["expired"]:
        return no("CONFIRMATION_INVALID", "Call preview_order again and show the user.")
    user, items, diets, allergens = load(con, user_id, cart)
    bad = check_cart(cart, user, items, diets, allergens)
    if bad:
        return bad
    if cart_hash(user, items, diets, allergens, cart) != conf["cart_hash"]:
        return no("CART_CHANGED", "The cart or profile changed. Preview again.")
    if reasons(conf["total"], user) and not (second_confirmation and conf["second_asked_at"]):
        con.execute("UPDATE confirmations SET second_asked_at = now() WHERE id = %s", (confirmation_id,))
        return no("SECOND_CONFIRMATION_REQUIRED", f"Not ordered yet. Ask the user again about the total of {conf['total']}.",
                  total=conf["total"], reasons=reasons(conf["total"], user))
    first = items[0]
    eta = max(i["prep_minutes"] for i in items) + travel_minutes(user["lat"], user["lng"], first["lat"], first["lng"])
    order = con.execute("""INSERT INTO orders (user_id, confirmation_id, restaurant_id, address, total, eta_minutes)
                           VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
                        (user_id, confirmation_id, first["restaurant_id"], user["address"], conf["total"], eta)).fetchone()
    for i in items:
        con.execute("INSERT INTO order_items VALUES (%s,%s,%s,%s,%s)", (order["id"], i["id"], i["name"], i["price"], i["quantity"]))
    con.execute("UPDATE confirmations SET used_at = now() WHERE id = %s", (confirmation_id,))
    con.execute("DELETE FROM cart_items WHERE user_id = %s", (user_id,))
    clear_limits(con, user_id)
    return {"ok": True, "code": "PLACED", "message": "Order placed.", "order_id": order["id"], "total": conf["total"], "eta_minutes": eta}

def view_cart(con, user_id):
    cart = lock_cart(con, user_id)
    user, items, diets, allergens = load(con, user_id, cart)
    return {"ok": True, "code": "OK", "message": f"{len(items)} dishes in the cart.", "items": lines(items), "total": total_of(items),
            "diet": diets[-1] if len(diets) > 1 and stricter(*diets) == diets[-1] else diets[0],
            "avoid_allergens": allergens, "max_total": cart["max_total"], "budget": user["budget"]}

# ---------- search and menu ----------

def local_dishes(con, city, restaurant_id=None):
    return con.execute("""SELECT d.*, r.name AS shop, r.cuisine, r.rating AS shop_rating, r.open_hours, r.lat, r.lng
                          FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
                          WHERE r.is_open AND r.city = %s AND (%s::text IS NULL OR r.id = %s)""",
                       (city, restaurant_id, restaurant_id)).fetchall()

def matches(query, rows):
    """Dishes whose name fits, else the cuisine, else the restaurant name."""
    words = [w.rstrip("s") for w in re.findall(r"[a-z0-9]+", query.lower())]
    for key in ("name", "cuisine", "shop"):
        found = [d for d in rows if all(w in d[key].lower() for w in words)]
        if found:
            return found
    return []

def similar_names(query, rows):
    plain = lambda s: re.sub(r"[^a-z ]", "", s.lower()).strip()      # compare words, never the number
    names = {d["shop"] for d in rows}
    score = lambda n: difflib.SequenceMatcher(None, plain(query), plain(n)).ratio()
    return [n for n in sorted(names, key=lambda n: (-score(n), n)) if score(n) >= 0.5][:3]

def dish_view(d):
    return {k: d[k] for k in ("id", "name", "price", "veg_type", "jain_friendly", "spice_level", "allergens", "eta_minutes")} | {"rating": float(d["rating"])}

def unknown_note(allergens):
    unknown = [a for a in allergens if a not in ALLERGENS]
    return f" Twiggy has no data on {', '.join(unknown)}: only names were checked. Warn the user." if unknown else ""

def safe_dishes(rows, user, diets, allergens, max_price, max_eta, min_spice, max_spice):
    hidden, safe = Counter(), []
    for d in rows:
        reason = block_reason(d, diets, allergens)
        if reason:
            hidden[reason] += 1
            continue
        d["eta_minutes"] = d["prep_minutes"] + travel_minutes(user["lat"], user["lng"], d["lat"], d["lng"])
        if (max_price is None or d["price"] <= max_price) and (max_eta is None or d["eta_minutes"] <= max_eta) \
                and min_spice <= d["spice_level"] <= max_spice:
            safe.append(d)
    return safe, dict(hidden)

def search_restaurants(con, user_id, query=None, cuisine=None, veg_only=False, max_price=None, min_rating=None, max_eta_minutes=None,
                       min_spice=0, max_spice=5, avoid_allergens=(), diet=None, sort="rating", limit=5, now=None):
    user, _, diets, allergens = load(con, user_id, lock_cart(con, user_id, avoid_allergens, diet))
    diets = diets + ["veg"] if veg_only else diets
    city = local_dishes(con, user["city"])
    rows = matches(query, city) if query else city
    known = bool(rows)
    rows = [d for d in rows if (not cuisine or d["cuisine"] == cuisine) and (not min_rating or d["shop_rating"] >= min_rating)]
    safe, hidden = safe_dishes(rows, user, diets, allergens, max_price, max_eta_minutes, min_spice, max_spice)
    if not safe:
        ok_here = sorted({d["cuisine"] for d in city if not block_reason(d, diets, allergens)})
        why = f"'{query}' was not found in {user['city']}." if not known else "Matching dishes exist but are unsafe for this user." if hidden and len(rows) == sum(hidden.values()) \
            else f"No {cuisine} restaurant is open in {user['city']}." if cuisine and not rows else "Safe dishes exist, but none fit the price, time, rating or spice limits."
        return no("NO_RESULTS", why + unknown_note(allergens), hidden=hidden, available_cuisines=ok_here,
                  did_you_mean=similar_names(query, city) if query and not known else [])
    now = now or datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%H:%M")
    key = {"rating": lambda d: (-d["rating"], d["eta_minutes"], d["price"], d["id"]),
           "price": lambda d: (d["price"], -d["rating"], d["id"]), "eta": lambda d: (d["eta_minutes"], -d["rating"], d["id"])}[sort]
    shops = {}
    for d in sorted(safe, key=lambda d: (not opens_now(d["open_hours"], now), key(d))):
        s = shops.setdefault(d["restaurant_id"], {"restaurant_id": d["restaurant_id"], "name": d["shop"], "cuisine": d["cuisine"],
            "description": f"{d['cuisine']} restaurant in {user['city']}", "rating": float(d["shop_rating"]), "open_hours": d["open_hours"],
            "opens_now": opens_now(d["open_hours"], now), "dishes": []})
        if len(s["dishes"]) < 3:
            s["dishes"].append(dish_view(d))
    return {"ok": True, "code": "OK", "message": f"{len(safe)} safe dishes in {len(shops)} restaurants." + unknown_note(allergens),
            "restaurants": list(shops.values())[:limit], "hidden": hidden}

def city_summary(con, user_id):
    """For the website's home page: each open restaurant's safe dishes in numbers, using the same safety check as search."""
    user, _, diets, allergens = load(con, user_id, lock_cart(con, user_id))
    rows = local_dishes(con, user["city"])
    safe, _ = safe_dishes(rows, user, diets, allergens, None, None, 0, 5)
    shops = {}
    for d in rows:
        s = shops.setdefault(d["restaurant_id"], {"restaurant_id": d["restaurant_id"], "name": d["shop"], "cuisine": d["cuisine"],
            "rating": float(d["shop_rating"]), "open_hours": d["open_hours"], "total_dishes": 0, "safe_dishes": 0,
            "lowest_price": None, "fastest_minutes": None, "photo_dish": None})
        s["total_dishes"] += 1
    for d in sorted(safe, key=lambda d: (-d["rating"], d["id"])):
        s = shops[d["restaurant_id"]]
        s["safe_dishes"] += 1
        s["lowest_price"] = min(s["lowest_price"] or d["price"], d["price"])
        s["fastest_minutes"] = min(s["fastest_minutes"] or d["eta_minutes"], d["eta_minutes"])
        s["photo_dish"] = s["photo_dish"] or d["name"]
    return {"ok": True, "code": "OK", "city": user["city"], "safe_dishes": len(safe), "total_dishes": len(rows),
            "restaurants": [s for s in shops.values() if s["safe_dishes"]]}

def get_menu(con, user_id, restaurant_id, avoid_allergens=(), diet=None):
    user, _, diets, allergens = load(con, user_id, lock_cart(con, user_id, avoid_allergens, diet))
    shop = con.execute("SELECT * FROM restaurants WHERE id = %s", (restaurant_id,)).fetchone()
    if not shop:
        return no("NOT_FOUND", "No such restaurant. Search again.")
    if shop["city"] != user["city"]:
        return no("OUT_OF_AREA", f"This restaurant does not deliver in {user['city']}.")
    if not shop["is_open"]:
        return no("RESTAURANT_CLOSED", "This restaurant is closed. Search for another one.")
    safe, hidden = safe_dishes(local_dishes(con, user["city"], restaurant_id), user, diets, allergens, None, None, 0, 5)
    return {"ok": True, "code": "OK", "message": f"{len(safe)} safe dishes, {sum(hidden.values())} hidden." + unknown_note(allergens),
            "restaurant_id": shop["id"], "name": shop["name"], "cuisine": shop["cuisine"], "open_hours": shop["open_hours"],
            "dishes": [dish_view(d) for d in sorted(safe, key=lambda d: d["id"])], "hidden": hidden}

# ---------- after ordering ----------

ORDER = """SELECT o.*, r.name AS shop, extract(epoch FROM now() - placed_at)::int AS seconds,
                  extract(epoch FROM cancelled_at - placed_at)::int AS cancelled_after
           FROM orders o JOIN restaurants r ON r.id = o.restaurant_id WHERE o.user_id = %s"""

def order_view(con, o):
    stop = o["seconds"] if o["cancelled_at"] is None else o["cancelled_after"]
    timeline = [{"status": s, "at": (o["placed_at"] + timedelta(seconds=t)).isoformat()} for s, t in STAGES if stop >= t]
    if o["cancelled_at"]:
        timeline.append({"status": "CANCELLED", "at": o["cancelled_at"].isoformat()})
    items = con.execute("SELECT dish_id, name, price, quantity FROM order_items WHERE order_id = %s ORDER BY dish_id", (o["id"],)).fetchall()
    return {"order_id": o["id"], "status": order_status(o["seconds"], o["cancelled_at"] is not None), "restaurant": o["shop"],
            "total": o["total"], "eta_minutes": o["eta_minutes"], "address": o["address"], "timeline": timeline, "items": items}

def list_orders(con, user_id):
    return [order_view(con, o) for o in con.execute(ORDER + " ORDER BY o.id DESC LIMIT 20", (user_id,)).fetchall()]

def track_order(con, user_id, order_id=None):
    if order_id is None:
        rows = list_orders(con, user_id)
        active = [o for o in rows if o["status"] not in ("DELIVERED", "CANCELLED")] or rows[:1]
        if len(active) > 1:
            return no("CHOOSE_ORDER", "Several orders are active. Ask which one.", orders=active)
        if not active:
            return no("NOT_FOUND", "There are no orders yet.")
        return {"ok": True, "code": "OK", "message": f"Order is {active[0]['status']}.", "orders": active}
    o = con.execute(ORDER + " AND o.id = %s", (user_id, order_id)).fetchone()
    if not o:
        return no("NOT_FOUND", "No such order.")
    view = order_view(con, o)
    return {"ok": True, "code": "OK", "message": f"Order is {view['status']}.", "orders": [view]}

def cancel_order(con, user_id, order_id):
    o = con.execute(ORDER + " AND o.id = %s FOR UPDATE OF o", (user_id, order_id)).fetchone()
    if not o:
        return no("NOT_FOUND", "No such order.")
    status = order_status(o["seconds"], o["cancelled_at"] is not None)
    if status not in ("PLACED", "ACCEPTED", "CANCELLED"):
        return no("CANNOT_CANCEL", f"The order is already {status}.", orders=[order_view(con, o)])
    con.execute("UPDATE orders SET cancelled_at = COALESCE(cancelled_at, now()) WHERE id = %s", (order_id,))
    return {**track_order(con, user_id, order_id), "code": "CANCELLED", "message": "The order is cancelled."}

def usual(con, user_id):
    """Most ordered dish from delivered orders, or None."""
    return con.execute("""SELECT i.dish_id, i.name, r.name AS restaurant, count(*) AS times FROM order_items i
                          JOIN orders o ON o.id = i.order_id JOIN restaurants r ON r.id = o.restaurant_id
                          WHERE o.user_id = %s AND o.cancelled_at IS NULL AND o.placed_at < now() - make_interval(secs => %s)
                          GROUP BY 1, 2, 3 ORDER BY times DESC, max(o.placed_at) DESC LIMIT 1""", (user_id, STAGES[-1][1])).fetchone()
