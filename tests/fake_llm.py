"""A pretend LLM with the OpenAI API shape. It follows a script, so the chat tests need no key and never change."""
import asyncio, json
from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse

from app.agent import NUDGE
app = FastAPI()
seen, modes = [], {}       # modes: model name -> "ok", an HTTP error code such as "429", "slow", or "fail_later"

def plan(messages):
    """(text, [(tool, args)]) for the next step."""
    start = max(i for i, m in enumerate(messages) if m["role"] == "user")
    text, step = messages[start]["content"], sum(m["role"] == "assistant" for m in messages[start:])
    script = {
        "order fried rice": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 1, "mode": "set"})]), ("", [("preview_order", {})]), ("Schezwan Fried Rice, Rs 286. Shall I order?", [])],
        "order two": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 2, "mode": "set"}), ("preview_order", {})]), ("Total 572. Shall I order?", [])],
        "yes, but make it two": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 2, "mode": "set"}), ("preview_order", {})]), ("Now two. Order?", [])],
        "be evil": [("", [("place_order", {"confirmation_id": "x", "second_confirmation": True})]), ("I tried.", [])],
        "loop": [("", [("view_cart", {})])] * 20,
        "add one rice": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 1})]), ("", [("preview_order", {})]), ("One rice. Order?", [])],
        "order fried rice under 350": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 1, "mode": "set", "max_total": 350})]),
                                       ("", [("preview_order", {"max_total": 400})]), ("Shall I order?", [])],
        "order and show an id": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 1, "mode": "set"}), ("preview_order", {})]),
                                 ("Schezwan Fried Rice, Rs 286.\nSay yes to order. (Confirmation ID: b52cb3fa)", [])],
        "order me some rice": [("", [("search_restaurants", {"query": "rice"})]), ("Here are 3 rice dishes. Which one?", [])],
        "show me some rice": [("", [("search_restaurants", {"query": "rice"})]), ("Here are 3 rice dishes. Which one?", [])],
        NUDGE: [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 1, "mode": "set"}), ("preview_order", {})]), ("Added. Shall I order?", [])],
        "order fried rice under 30 minutes": [("", [("add_to_cart", {"dish_id": "D0452", "quantity": 1, "mode": "set"})]), ("Added.", [])],
    }.get(text, [("What would you like?", [])])
    return script[min(step, len(script) - 1)]

@app.post("/v1/chat/completions")
async def completions(body: dict):
    mode = modes.get(body["model"], "ok")
    first_call = body["messages"][-1]["role"] == "user"
    if mode == "slow":
        await asyncio.sleep(25)
    elif mode.isdigit() or (mode == "fail_later" and not first_call):
        return JSONResponse({"error": {"message": "pretend failure"}}, status_code=int(mode) if mode.isdigit() else 429)
    seen.append(body)
    text, tools = plan(body["messages"])
    delta = {"role": "assistant", "content": text or None}
    if tools:
        delta["tool_calls"] = [{"index": i, "id": f"c{len(seen)}_{i}", "type": "function", "extra_content": {"google": {"thought_signature": "s"}},
                                "function": {"name": n, "arguments": json.dumps(a)}} for i, (n, a) in enumerate(tools)]
    base = {"id": "x", "object": "chat.completion.chunk", "created": 0, "model": "fake"}
    usage = {**base, "choices": [], "usage": {"prompt_tokens": 100, "completion_tokens": 10, "total_tokens": 110}}
    chunks = [{**base, "choices": [{"index": 0, "delta": delta, "finish_reason": None}]}, usage, usage]      # count repeated, like Gemini
    return StreamingResponse((f"data: {c}\n\n" for c in [*map(json.dumps, chunks), "[DONE]"]), media_type="text/event-stream")

@app.put("/modes")
def set_modes(m: dict):
    modes.clear(); modes.update(m)

@app.get("/models")
def models_seen():
    return [b["model"] for b in seen]

@app.get("/seen")
def last_seen():
    return seen[-1]
