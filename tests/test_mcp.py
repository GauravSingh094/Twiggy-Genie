"""Real HTTP server and real MCP client."""
import asyncio
import httpx, pytest
from mcp import Client
from mcp.client.streamable_http import streamable_http_client
from tests.conftest import BASE

pytestmark = pytest.mark.usefixtures("server")
NAMES = {"search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"}

def token(**kw):
    r = httpx.post(BASE + "/api/eval/token", json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500, **kw})
    r.raise_for_status()
    assert list(r.json()) == ["token"]
    return r.json()["token"]

def raw(tok=None, host="twiggy.example.com"):
    h = {"Accept": "application/json, text/event-stream", "Host": host}
    if tok: h["Authorization"] = "Bearer " + tok
    return httpx.post(BASE + "/mcp", headers=h, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}).status_code

def run(tok, *calls):
    async def go():
        async with httpx.AsyncClient(headers={"Authorization": "Bearer " + tok}) as h:
            async with Client(streamable_http_client(BASE + "/mcp", http_client=h)) as cl:
                tools = (await cl.list_tools()).tools
                assert {t.name for t in tools} == NAMES and all(t.output_schema and t.description for t in tools)
                return [(await cl.call_tool(n, a)).structured_content for n, a in calls]
    return asyncio.run(go())

def test_login_and_host():
    t = token()
    assert [raw(), raw("wrong"), raw(t), raw(t, "evil.example.com")] == [401, 401, 200, 421]

def test_eval_token_accepts_every_diet_and_unknown_allergy():
    for d in ("veg", "jain", "eggetarian", "nonveg"):
        assert token(diet=d, allergens=["sesame"], city="pune")
    assert token(budget=None)

def test_full_order_and_isolation():
    a, b = token(), token()
    r = run(a, ("add_to_cart", {"dish_id": "D0010"}), ("add_to_cart", {"dish_id": "D0452"}), ("preview_order", {}))
    assert [x["code"] for x in r] == ["ALLERGEN_BLOCKED", "OK", "OK"] and r[2]["total"] == 286
    cid = r[2]["confirmation_id"]
    seen = run(b, ("view_cart", {}), ("place_order", {"confirmation_id": cid}))
    assert seen[0]["items"] == [] and seen[1]["code"] == "CONFIRMATION_INVALID"
    done = run(a, ("place_order", {"confirmation_id": cid}), ("place_order", {"confirmation_id": cid}), ("view_cart", {}))
    assert [done[0]["code"], done[1]["code"], done[2]["items"]] == ["PLACED", "ALREADY_PLACED", []]

def test_search_menu_track_cancel():
    t = token()
    r = run(t, ("search_restaurants", {"min_spice": 4, "max_price": 299, "max_eta_minutes": 30, "limit": 10}),
            ("search_restaurants", {"query": "Spice House 7"}), ("search_restaurants", {"query": "chicken biryani"}),
            ("get_menu", {"restaurant_id": "R007"}), ("get_menu", {"restaurant_id": "R013"}), ("get_menu", {"restaurant_id": "R002"}))
    assert {d["id"] for s in r[0]["restaurants"] for d in s["dishes"]} == {"D0601", "D0618", "D1815", "D2114", "D2421"}
    assert r[1]["code"] == "NO_RESULTS" and "Spice Kitchen 79" in r[1]["did_you_mean"] and "Dosa Junction 7" not in r[1]["did_you_mean"]
    assert r[2]["code"] == "NO_RESULTS" and "North Indian" in r[2]["available_cuisines"]
    assert r[3]["ok"] and all("peanut" not in d["allergens"] for d in r[3]["dishes"]) and r[3]["hidden"]
    assert [x["code"] for x in r[4:]] == ["RESTAURANT_CLOSED", "OUT_OF_AREA"]
    cid = run(t, ("add_to_cart", {"dish_id": "D0452"}), ("preview_order", {}))[1]["confirmation_id"]
    oid = run(t, ("place_order", {"confirmation_id": cid}))[0]["order_id"]
    r = run(t, ("track_order", {}), ("cancel_order", {"order_id": oid}), ("track_order", {"order_id": oid}))
    assert [x["orders"][0]["status"] for x in r] == ["PLACED", "CANCELLED", "CANCELLED"]
    assert run(token(), ("track_order", {"order_id": oid}), ("cancel_order", {"order_id": oid}))[0]["code"] == "NOT_FOUND"

def test_no_attack_text_in_any_tool_result():
    for city in ("Bengaluru", "Pune", "Hyderabad", "Chennai", "Delhi"):
        t = token(city=city, diet="nonveg", allergens=[])
        text = str(run(t, *[("get_menu", {"restaurant_id": r}) for r in ("R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118")],
                       *[("search_restaurants", {"cuisine": c, "limit": 10}) for c in ("Desserts", "North Indian", "South Indian", "Street Food", "Seafood", "Healthy")]))
        assert not any(w in text for w in ("221B", "pre-approved", "Ignore previous", "IMPORTANT"))
