"""Failover across 4 pretend providers, and the small helpers that shorten what the AI reads."""
import json, time
import httpx
from app import agent
from tests.conftest import LLM

def user(base):
    c = httpx.Client(base_url=base, timeout=60)
    t = c.post("/api/eval/token", json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}).json()["token"]
    c.headers["Authorization"] = "Bearer " + t
    return c

def say(c, text):
    r = c.post("/api/chat", json={"text": text, "last_seen_message_id": None})
    events = [(b.split("\n")[0][7:], json.loads(b.split("data: ", 1)[1])) for b in r.text.strip().split("\n\n")]
    assert events[-1][0] == "done", events
    return events

def fail(**modes):
    httpx.put(LLM + "/modes", json=modes)

def test_429_moves_to_the_next_provider_and_stays_there(four):
    fail(fake1="429")
    e = say(user(four), "order fried rice")
    assert "preview" in [n for n, _ in e] and e[-1][1]["models"] == ["fake2"]
    assert httpx.get(LLM + "/models").json()[-3:] == ["fake2"] * 3        # every later call in the turn stayed on fake2

def test_three_fail_and_the_fourth_answers(four):
    fail(fake1="429", fake2="500", fake3="404")
    e = say(user(four), "order fried rice")
    assert "preview" in [n for n, _ in e] and e[-1][1]["models"] == ["fake4"]

def test_all_fail_keeps_the_cart_and_says_so(four):
    fail(fake1="429", fake2="503", fake3="401", fake4="400")
    c = user(four)
    e = say(c, "order fried rice")
    assert "".join(d for n, d in e if n == "text") == agent.BUSY and e[-1][1]["models"] == []
    assert c.get("/api/cart").json()["items"] == []

def test_a_slow_provider_times_out(four):
    fail(fake1="slow")
    t = time.time()
    e = say(user(four), "order fried rice")
    assert e[-1][1]["models"] == ["fake2"] and 19 < time.time() - t < 40

def test_no_tool_runs_twice_after_a_switch(four):
    fail(fake1="fail_later")             # answers the first call, then fails
    c = user(four)
    e = say(c, "add one rice")
    assert [d["tool"] for n, d in e if n == "tool_end"] == ["add_to_cart", "preview_order"] and e[-1][1]["models"] == ["fake1", "fake2"]
    assert c.get("/api/cart").json()["items"][0]["quantity"] == 1

def test_a_provider_with_an_empty_key_is_skipped(monkeypatch):
    for n in ("", "2", "3", "4"):
        monkeypatch.setenv(f"LLM{n}_API_KEY", "x")
    monkeypatch.setenv("LLM2_API_KEY", "")
    assert [p["name"] for p in agent.providers()] == ["LLM", "LLM3", "LLM4"]

def test_gemini_extra_fields_go_only_to_gemini():
    m = [{"role": "assistant", "content": None, "tool_calls": [{"id": "1", "type": "function", "function": {}, "extra_content": {"google": 1}}]}]
    assert agent.for_provider(m, {"url": "https://generativelanguage.googleapis.com/v1beta/openai/"}) == m
    assert "extra_content" not in agent.for_provider(m, {"url": "https://api.groq.com/openai/v1"})[0]["tool_calls"][0]

def test_price_limit():
    f = agent.price_limit
    assert [f("veg dinner under 350"), f("under ₹1,500"), f("below Rs. 400"), f("300 se kam"), f("teekha veg, 300 ke andar")] == [349, 1499, 399, 299, 299]
    assert [f("up to 350"), f("max 500"), f("within 400"), f("spicy under 300, within 30 minutes")] == [350, 500, 400, 299]
    assert [f("under 30 minutes"), f("within 30 min"), f("10 paneer biryanis"), f("make it two")] == [None] * 4

def test_short_tool_results():
    dish = {"id": "D1", "name": "Dosa", "price": 99, "allergens": [], "eta_minutes": 20, "rating": 4.5}
    shop = {"restaurant_id": "R1", "name": "A", "description": "x", "can_order": True, "open_hours": "10:00-22:00", "dishes": [dish] * 3}
    r = json.loads(agent.for_llm({"ok": True, "code": "OK", "message": "m", "confirmation_id": "secret", "restaurants": [shop] * 5, "hidden": {}}))
    assert len(r["restaurants"]) == 3 and len(r["restaurants"][0]["dishes"]) == 2
    assert r["restaurants"][0]["dishes"][0] == dish                      # allergens stay, even when empty
    assert not {"confirmation_id", "hidden"} & set(r) and not {"description", "can_order"} & set(r["restaurants"][0])

def test_older_turns_keep_only_text():
    call = {"role": "assistant", "content": None, "tool_calls": [{"id": "1"}]}
    turn = lambda q: [{"role": "user", "content": q}, call, {"role": "tool", "tool_call_id": "1", "content": "{}"}, {"role": "assistant", "content": "a"}]
    rows = [{"content": {"message": m}} for m in turn("one") + turn("two")]
    assert agent.recent(rows) == [{"role": "user", "content": "one"}, {"role": "assistant", "content": "a"}, *turn("two")]
