import json, secrets
import httpx, pytest
from app.agent import PROMPT, is_yes
from tests.conftest import LLM

PROFILE = {"city": "Bengaluru", "address": "12 MG Road", "diet": "veg", "allergens": ["peanut"], "budget": 500}

@pytest.fixture
def web(server):
    # the server sets a Secure cookie because its public address is https, so the test passes it on by hand
    # each test user gets its own address, so the login limit does not stop the tests
    with httpx.Client(base_url=server, timeout=30, headers={"X-Forwarded-For": f"10.{secrets.randbelow(256)}.{secrets.randbelow(256)}.{secrets.randbelow(256)}"}) as c:
        c.email = f"t-{secrets.token_hex(6)}@test.invalid"
        r = c.post("/api/auth/signup", json={"email": c.email, "password": "correct horse", **PROFILE})
        assert r.status_code == 200 and all(x in r.headers["set-cookie"] for x in ("HttpOnly", "Secure", "SameSite=lax"))
        c.headers["cookie"] = r.headers["set-cookie"].split(";")[0]
        c.seen = None
        yield c

def say(c, text, seen="last"):
    r = c.post("/api/chat", json={"text": text, "last_seen_message_id": c.seen if seen == "last" else seen})
    events = [(b.split("\n")[0][7:], json.loads(b.split("data: ", 1)[1])) for b in r.text.strip().split("\n\n")]
    assert events[-1][0] == "done", events
    c.seen = events[-1][1]["message_id"]
    return events

def names(events):
    return [n for n, _ in events]

def test_account(web, server):
    assert web.get("/api/me").json()["address"] == "12 MG Road"
    assert httpx.get(server + "/api/me").status_code == 401
    assert web.post("/api/auth/signup", json={"email": web.email.upper(), "password": "correct horse", **PROFILE}).status_code == 409
    bad = [httpx.post(server + "/api/auth/login", json={"email": e, "password": "wrong password"}) for e in (web.email, "nobody@test.invalid")]
    assert [r.status_code for r in bad] == [401, 401] and bad[0].text == bad[1].text
    assert httpx.post(server + "/api/auth/login", json={"email": web.email, "password": "correct horse"}).status_code == 200
    assert web.put("/api/me", json={**PROFILE, "city": "Paris"}).status_code == 422
    t = web.post("/api/me/token").json()["token"]
    h = {"Authorization": "Bearer " + t}
    assert httpx.get(server + "/api/me", headers=h).status_code == 200
    assert web.delete("/api/me/token").json() == {"cancelled": 1} and httpx.get(server + "/api/me", headers=h).status_code == 401
    web.post("/api/auth/logout"); assert web.get("/api/me").status_code == 401

def test_rest_refusals(web):
    r = web.post("/api/cart/items", json={"dish_id": "D0010"})
    assert (r.status_code, r.json()["code"]) == (409, "ALLERGEN_BLOCKED")
    assert web.get("/api/orders/999999").status_code == 404
    assert web.get("/api/restaurants", params={"cuisine": "Biryani"}).json()["code"] == "NO_RESULTS"

def test_order_needs_a_seen_preview_and_a_yes(web):
    e = say(web, "order fried rice")
    assert "preview" in names(e) and e[-1][1]["waiting_for_yes"] and e[-1][1]["tool_calls"] == 2
    assert e[-1][1]["usage"] == {"input": 300, "output": 30}        # 3 LLM calls; a count repeated in the stream is added once
    assert web.get("/api/orders").json() == []
    say(web, "yes", seen=None)                                  # the browser never showed the preview
    assert web.get("/api/orders").json() == []
    say(web, "order fried rice")
    e = say(web, "haan, kar do")
    assert "order" in names(e) and web.get("/api/orders").json()[0]["total"] == 286
    say(web, "yes"); assert len(web.get("/api/orders").json()) == 1

def test_yes_with_a_change_and_no_do_not_order(web):
    say(web, "order fried rice"); e = say(web, "yes, but make it two")
    assert web.get("/api/cart").json()["total"] == 572 and "preview" in names(e)
    say(web, "nahi, abhi mat order karo"); say(web, "ok")
    assert web.get("/api/orders").json() == []

def test_question_keeps_the_preview(web):
    say(web, "order fried rice"); assert say(web, "how long will it take?")[-1][1]["waiting_for_yes"]
    say(web, "yes"); assert len(web.get("/api/orders").json()) == 1

def test_over_budget_needs_two_yes(web):
    say(web, "order two"); e = say(web, "yes")
    assert web.get("/api/orders").json() == [] and e[-1][1]["waiting_for_yes"]
    say(web, "yes"); assert web.get("/api/orders").json()[0]["total"] == 572

def test_llm_cannot_order_and_cannot_loop_forever(web):
    e = say(web, "be evil")
    assert [d["code"] for n, d in e if n == "tool_end"] == ["NOT_ALLOWED"]
    sent = httpx.get(LLM + "/seen").json()
    assert "place_order" not in [t["function"]["name"] for t in sent["tools"]]
    assert "extra_content" not in sent["messages"][-2]["tool_calls"][0]      # only Gemini gets its extra fields back
    assert say(web, "loop")[-1][1]["tool_calls"] == 8

def test_under_350_means_349_even_if_the_ai_says_more(web):
    e = say(web, "order fried rice under 350")
    assert [d["args"]["max_total"] for n, d in e if n == "tool_end"] == [349, 349] and web.get("/api/cart").json()["max_total"] == 349

def test_under_30_minutes_sets_no_price_limit(web):
    say(web, "order fried rice under 30 minutes")
    assert web.get("/api/cart").json()["max_total"] is None

def test_a_made_up_confirmation_id_is_never_shown(web):
    e = say(web, "order and show an id")
    shown = "".join(d for n, d in e if n == "text")
    assert "Say yes to order." in shown and "b52cb3fa" not in shown and "onfirmation" not in shown
    assert "b52cb3fa" not in json.dumps(web.get("/api/chat").json())

def test_order_me_adds_a_dish_and_shows_a_preview(web):
    e = say(web, "order me some rice")              # the AI only lists options; the app reminds it once
    assert "preview" in names(e) and e[-1][1]["waiting_for_yes"] and len(web.get("/api/cart").json()["items"]) == 1

def test_show_me_does_not_fill_the_cart(web):
    e = say(web, "show me some rice")
    assert "preview" not in names(e) and web.get("/api/cart").json()["items"] == []

def test_clear_chat_cancels_the_preview(web):
    say(web, "order fried rice"); web.delete("/api/chat"); say(web, "yes")
    assert web.get("/api/orders").json() == []

def test_live_tracking(web, server):
    say(web, "order fried rice"); oid = [d for n, d in say(web, "yes") if n == "order"][0]["order_id"]
    with web.stream("GET", f"/api/orders/{oid}/events") as r:
        assert next(l for l in r.iter_lines() if l.startswith("data:")).count("PLACED")
    other = httpx.Client(base_url=server, headers={"Authorization": "Bearer " + httpx.post(server + "/api/eval/token",
                         json={"diet": "veg", "allergens": [], "city": "Bengaluru"}).json()["token"]})
    assert other.get(f"/api/orders/{oid}/events").status_code == 404         # another user's order
    assert web.get("/api/orders/999999/events").status_code == 404           # no such order

def test_prompt_follows_the_latest_message_language():
    assert "Reply in the language of the user's latest message: English, Hindi or Hinglish." in PROMPT
    assert 'A bare "yes" or "haan" keeps the current language.' in PROMPT

def test_what_counts_as_yes():
    assert all(map(is_yes, ["yes", "Yes please", "ok", "haan", "haan, kar do", "go ahead", "confirm", "ji haan", "theek hai", "हाँ"]))
    assert not any(map(is_yes, ["no", "nahi", "nahi, abhi mat order karo", "yes but make it two", "ok wait", "yes?", "don't order", "haan lekin kam teekha",
                                "something nice", "yes add a dessert", "not yes", "ok cancel", ""]))

def test_login_limit(server):
    codes = [httpx.post(server + "/api/auth/login", headers={"X-Forwarded-For": "203.0.113.9"},
                        json={"email": "x@test.invalid", "password": "wrong password"}).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]

def test_city_summary_counts_only_safe_dishes(web):
    s = web.get("/api/city").json()
    search = web.get("/api/restaurants", params={"limit": 50}).json()
    assert s["city"] == "Bengaluru" and s["safe_dishes"] == int(search["message"].split()[0])
    assert s["total_dishes"] == s["safe_dishes"] + sum(search["hidden"].values())
    dishes = {d["id"]: d for d in json.load(open("data/dishes.json"))}
    names = {d["name"]: d for d in dishes.values()}
    for r in s["restaurants"]:
        assert 0 < r["safe_dishes"] <= r["total_dishes"] and r["lowest_price"] > 0 and r["fastest_minutes"] > 0
        assert "peanut" not in names[r["photo_dish"]]["allergens"]

def test_chat_sends_the_dishes_a_search_found(web):
    events = say(web, "show me some rice")
    found = [d for n, d in events if n == "dishes"]
    assert found and 0 < len(found[0]) <= 6
    dishes = {d["id"]: d for d in json.load(open("data/dishes.json"))}
    for d in found[0]:
        assert dishes[d["id"]]["name"] == d["name"] and dishes[d["id"]]["price"] == d["price"] and d["restaurant"]
        assert "peanut" not in d["allergens"]
