from app.rules import *

def dish(name="X", veg="veg", jain=False, allergens=()):
    return {"name": name, "veg_type": veg, "jain_friendly": jain, "allergens": list(allergens)}

def test_diets():
    allowed = {"veg": "veg", "jain": "", "eggetarian": "veg egg", "nonveg": "veg egg nonveg", "unknown": ""}
    for diet, ok in allowed.items():
        for v in ("veg", "egg", "nonveg"):
            assert diet_ok(dish(veg=v), diet) == (v in ok.split())
    assert diet_ok(dish(jain=True), "jain")

def test_allergens():
    assert clean_allergens(["Tree-nut", "milk", "NUTS", "sesame", ""]) == ["dairy", "peanut", "sesame", "tree_nut"]
    assert block_reason(dish(allergens=["gluten", "egg"]), ["nonveg"], ["egg"]) == "ALLERGEN_BLOCKED"
    assert block_reason(dish("Fish Fry"), ["nonveg"], ["fish"]) == "ALLERGEN_BLOCKED"

def test_time():
    assert [opens_now("18:00-02:00", t) for t in ("17:59", "18:00", "01:59", "02:00")] == [False, True, True, False]
    assert [order_status(s) for s in (59, 60, 120, 240, 360)] == ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
    assert order_status(999, cancelled=True) == "CANCELLED"

def test_stricter():
    assert stricter("veg", "jain") == "jain" and stricter(None, "veg") == "veg" and stricter("jain", "eggetarian") == "jain"
