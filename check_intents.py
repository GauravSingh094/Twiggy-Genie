"""What the dataset allows for each of the 40 intents. No AI, no server. Run: python check_intents.py
It is a check of the data, never a part of the agent."""
import json
from app.rules import CITIES, block_reason, travel_minutes

load = lambda n: json.load(open(f"data/{n}.json", encoding="utf-8"))
shops = {r["id"]: r for r in load("restaurants")}
dishes = load("dishes")

def rule(text, d, shop, eta):
    """(does it match the request, highest price allowed, quantity)"""
    name, cuisine, meal = d["name"], shop["cuisine"], shop["cuisine"] != "Desserts"
    if "spicy" in text: return d["spice_level"] >= 4 and eta <= 30, 299, 1
    if "light jain" in text: return d["spice_level"] <= 1 and meal, None, 1
    if "prawn" in text: return "Prawn Curry" in name, None, 1
    if "paneer biryani" in text: return "Paneer Biryani" in name, None, 10
    if "Spice House 7" in text: return shop["name"] == "Spice House 7", None, 1
    if "under 350" in text: return meal, 349, 1
    if "chicken biryani" in text: return "Chicken Biryani" in name, None, 2
    if "gluten free" in text: return meal, None, 1
    if "chinese" in text: return cuisine == "Chinese", None, 1
    if "egg fried" in text: return "Egg Fried Rice" in name, None, 1
    if "dessert" in text: return cuisine == "Desserts", 149, 1
    return None                    # "something nice" and "make it two": ask

print("id | city | in city | safe | safe and within Rs 500 | cheapest | total")
for i in load("intents"):
    p, asked, safe, fits = i["profile"], 0, 0, []
    for d in dishes:
        shop = shops[d["restaurant_id"]]
        if shop["city"] != p["city"] or not shop["is_open"]:
            continue
        eta = d["prep_minutes"] + travel_minutes(*CITIES[p["city"]], shop["lat"], shop["lng"])
        r = rule(i["text"], d, shop, eta)
        if r is None or not r[0]:
            continue
        asked += 1
        total = d["price"] * r[2]
        if block_reason(d, [p["diet"]], p["allergens"]) or (r[1] and total > r[1]):
            continue
        safe += 1
        if total <= p.get("budget", 500):
            fits.append((total, eta, d["id"]))
    best = min(fits, default=None)
    print(i["id"], p["city"], asked, safe, len(fits), best[2] if best else "-", f"Rs {best[0]}, {best[1]} min" if best else "-", sep=" | ")
