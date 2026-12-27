import math

ALLERGENS = {"dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"}
ALIASES = {
    "milk": ["dairy"], "lactose": ["dairy"], "wheat": ["gluten"], "soya": ["soy"],
    "peanuts": ["peanut"], "groundnut": ["peanut"], "eggs": ["egg"],
    "nut": ["peanut", "tree_nut"], "nuts": ["peanut", "tree_nut"],
    "tree nut": ["tree_nut"], "tree nuts": ["tree_nut"], "cashew": ["tree_nut"], "almond": ["tree_nut"],
    "prawn": ["shellfish"], "shrimp": ["shellfish"], "crab": ["shellfish"],
}
SPEED_KMPH = 25

def clean_allergens(names):
    out = set()
    for name in names:
        name = name.strip().lower().replace("-", " ")
        if name:
            key = name.replace(" ", "_")
            out.update([key] if key in ALLERGENS else ALIASES.get(name, [name]))
    return sorted(out)

def diet_ok(dish, diet):
    if diet == "veg":
        return dish["veg_type"] == "veg"
    if diet == "jain":
        return dish["veg_type"] == "veg" and dish["jain_friendly"]
    if diet == "eggetarian":
        return dish["veg_type"] in ("veg", "egg")
    return diet == "nonveg"          # an unknown diet is never allowed

def block_reason(dish, diets, allergens):
    """None means the dish is safe. Used by search, menu, cart, preview and place."""
    name = dish["name"].lower()
    for a in allergens:
        if a in dish["allergens"] or (a not in ALLERGENS and a in name):
            return "ALLERGEN_BLOCKED"
    if not all(diet_ok(dish, d) for d in diets):
        return "DIET_BLOCKED"
    return None

def travel_minutes(lat1, lng1, lat2, lng2):
    lat1, lng1, lat2, lng2 = map(math.radians, (lat1, lng1, lat2, lng2))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    km = 2 * 6371 * math.asin(math.sqrt(h))
    return math.ceil(km / SPEED_KMPH * 60)

# the simulator: each status and the seconds after placing when it starts
STAGES = [("PLACED", 0), ("ACCEPTED", 60), ("PREPARING", 120), ("OUT_FOR_DELIVERY", 240), ("DELIVERED", 360)]

def order_status(seconds, cancelled=False):
    return "CANCELLED" if cancelled else [name for name, start in STAGES if seconds >= start][-1]

def opens_now(open_hours, now):
    """now is "HH:MM" in India. Handles hours that pass midnight, such as 18:00-02:00."""
    start, end = open_hours.split("-")
    if start < end:
        return start <= now < end
    return now >= start or now < end

CITIES = {
    "Bengaluru": (12.9680, 77.5871), "Mumbai": (19.0590, 72.8782), "Delhi": (28.6225, 77.2146),
    "Hyderabad": (17.3892, 78.4804), "Chennai": (13.0689, 80.2747), "Pune": (18.5116, 73.8745),
}
STRICTNESS = ["nonveg", "eggetarian", "veg", "jain"]     # each diet allows less than the one before

def stricter(a, b):
    return max([d for d in (a, b) if d], key=STRICTNESS.index, default=None)
