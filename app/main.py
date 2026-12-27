import asyncio, contextlib, json, logging, secrets
from collections import defaultdict
from typing import Annotated, Literal
from anyio import to_thread
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.gzip import GZipMiddleware
from starlette.staticfiles import StaticFiles
from app import agent, auth, commerce
from app.auth import current_user, get_token, limit
from app.db import call, pool
from app.mcp_server import URL, Diet, mcp, mcp_app
from app.rules import CITIES

log = logging.getLogger("uvicorn.error")
User = Depends(current_user)
busy = defaultdict(asyncio.Lock)

@contextlib.asynccontextmanager
async def lifespan(app):
    pool.open()
    async with mcp.session_manager.run():
        yield
    pool.close()

app = FastAPI(title="Twiggy", lifespan=lifespan)

def ip(request: Request):
    return request.client.host if request.client else "?"

def answer(result):
    """Business refusals become HTTP 409 or 404 with the same code and message as the MCP tools."""
    return JSONResponse(result, 200 if result["ok"] else 404 if result["code"] == "NOT_FOUND" else 409)

class Profile(BaseModel):
    city: str
    address: str = Field("", max_length=300)
    diet: Diet
    allergens: list[str] = Field([], max_length=20)
    budget: int | None = Field(None, gt=0, le=1_000_000)

    @field_validator("city")
    @classmethod
    def known_city(cls, v):
        v = v.strip().title()
        if v not in CITIES:
            raise ValueError(f"city must be one of {', '.join(CITIES)}")
        return v

class Login(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=200)

class Signup(Login, Profile):
    pass

class Item(BaseModel):
    dish_id: str
    quantity: int | None = None
    mode: Literal["add", "set"] = "set"
    replace_dish_id: str | None = None
    replace_cart: bool = False

class Place(BaseModel):
    confirmation_id: str
    second_confirmation: bool = False

class Chat(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    last_seen_message_id: int | None = None

# ---------- eval token & health ----------

@app.post("/api/eval/token")
def eval_token(p: Profile, request: Request):
    limit("eval" + ip(request), 120)
    def make(con):
        user_id = auth.create_user(con, f"eval-{secrets.token_hex(8)}@eval.invalid", None, p)
        return auth.new_token(con, user_id, "eval")
    return {"token": call(make)}

@app.get("/health")
def health():
    call(lambda con: con.execute("SELECT 1 FROM restaurants LIMIT 1"))
    return {"ok": True}

# ---------- account ----------

def log_in(response, user_id):
    response.set_cookie("session", call(auth.new_token, user_id, "web"), max_age=7 * 86400,
                        httponly=True, samesite="lax", secure=URL.startswith("https"))
    return {"ok": True}

@app.post("/api/auth/signup")
def signup(p: Signup, request: Request, response: Response):
    limit("login" + ip(request), 10)
    return log_in(response, call(auth.create_user, auth.valid_email(p.email), p.password, p))

@app.post("/api/auth/login")
def login(p: Login, request: Request, response: Response):
    limit("login" + ip(request), 10)
    return log_in(response, call(auth.check_password, p.email.strip().lower(), p.password))

@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    call(lambda con: con.execute("DELETE FROM api_tokens WHERE token_hash = %s", (auth.sha(get_token(request)),)))
    response.delete_cookie("session")
    return {"ok": True}

@app.get("/api/me")
def me(user: int = User):
    return call(lambda con: con.execute("SELECT email, city, address, diet, allergens, budget FROM users WHERE id = %s", (user,)).fetchone())

@app.put("/api/me")
def update_me(p: Profile, user: int = User):
    call(lambda con: con.execute(
        "UPDATE users SET city=%s, address=%s, lat=%s, lng=%s, diet=%s, allergens=%s, budget=%s WHERE id=%s",
        (p.city, p.address or f"{p.city} city centre", *CITIES[p.city], p.diet, auth.clean_allergens(p.allergens), p.budget, user)))
    return me(user)

@app.post("/api/me/token")
def make_token(user: int = User):
    return {"token": call(auth.new_token, user, "mcp")}

@app.delete("/api/me/token")
def cancel_tokens(user: int = User):
    return {"cancelled": call(lambda con: con.execute("DELETE FROM api_tokens WHERE user_id = %s AND kind = 'mcp'", (user,)).rowcount)}

# ---------- food and orders ----------

@app.get("/api/restaurants")
def restaurants(query: str | None = None, cuisine: str | None = None, veg_only: bool = False, max_price: int | None = None,
                min_rating: float | None = None, max_eta_minutes: int | None = None, min_spice: int = 0, max_spice: int = 5,
                sort: Literal["rating", "price", "eta"] = "rating", limit: Annotated[int, Field(ge=1, le=50)] = 5, user: int = User):
    r = call(commerce.search_restaurants, user, query, cuisine, veg_only, max_price, min_rating, max_eta_minutes, min_spice, max_spice,
             (), None, sort, limit)
    return JSONResponse(r)          # an empty search is not an error

@app.get("/api/city")
def city(user: int = User):
    return call(commerce.city_summary, user)

@app.get("/api/restaurants/{restaurant_id}/menu")
def menu(restaurant_id: str, user: int = User):
    return answer(call(commerce.get_menu, user, restaurant_id))

@app.get("/api/cart")
def cart(user: int = User):
    return answer(call(commerce.view_cart, user))

@app.post("/api/cart/items")
def cart_item(i: Item, user: int = User):
    return answer(call(commerce.add_to_cart, user, i.dish_id, i.quantity, i.mode, i.replace_dish_id, i.replace_cart))

@app.delete("/api/cart")
def empty_cart(user: int = User):
    call(commerce.empty_cart, user)
    return cart(user)

@app.post("/api/orders/preview")
def preview(user: int = User):
    return answer(call(commerce.preview_order, user))

@app.post("/api/orders")
def place(p: Place, user: int = User):
    return answer(call(commerce.place_order, user, p.confirmation_id, p.second_confirmation))

@app.get("/api/orders")
def orders(user: int = User):
    return call(commerce.list_orders, user)

@app.get("/api/orders/{order_id}")
def order(order_id: int, user: int = User):
    return answer(call(commerce.track_order, user, order_id))

@app.post("/api/orders/{order_id}/cancel")
def cancel(order_id: int, user: int = User):
    return answer(call(commerce.cancel_order, user, order_id))

SSE = {"media_type": "text/event-stream", "headers": {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}}

def event(name, data):
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

@app.get("/api/orders/{order_id}/events")
async def order_events(order_id: int, user: int = User):
    first = await to_thread.run_sync(call, commerce.track_order, user, order_id)
    if not first["ok"]:                     # not found, or another user's order: refuse before the stream starts
        return answer(first)

    async def stream():
        old = None
        while True:
            r = await to_thread.run_sync(call, commerce.track_order, user, order_id)
            if not r["ok"]:
                return
            view = r["orders"][0]
            if view["status"] != old:
                old = view["status"]
                yield event("status", view)
            if old in ("DELIVERED", "CANCELLED"):
                return
            yield ": still here\n\n"
            await asyncio.sleep(2)
    return StreamingResponse(stream(), **SSE)

# ---------- chat ----------

@app.get("/api/chat")
def chat_history(user: int = User):
    rows = call(agent.history, user)
    return [{"id": r["id"], "role": r["role"], "text": r["content"]["message"]["content"]} for r in rows
            if r["role"] != "tool" and not r["content"]["message"].get("tool_calls")]

@app.delete("/api/chat")
def clear_chat(user: int = User):
    call(lambda con: con.execute("DELETE FROM messages WHERE user_id = %s", (user,)))
    return {"ok": True}

@app.post("/api/chat")
async def chat(c: Chat, request: Request, user: int = User):
    limit(f"chat{user}", 20)
    if busy[user].locked():
        raise HTTPException(409, "Genie is still answering your last message.")
    async def stream():
        async with busy[user]:
            try:
                async for name, data in agent.chat(user, get_token(request), c.text, c.last_seen_message_id):
                    yield event(name, data)
            except Exception as e:           # the cart and orders are already saved in the database
                log.error("chat failed for user %s: %s", user, type(e).__name__, exc_info=True)
                yield event("error", {"message": "Genie had a problem. Your cart is saved. Please try again."})
    return StreamingResponse(stream(), **SSE)

class Site(StaticFiles):
    """The built website. Hashed files never change, photos change rarely, HTML must always be checked."""
    async def get_response(self, path, scope):
        r = await super().get_response(path, scope)
        r.headers["Cache-Control"] = ("public, max-age=31536000, immutable" if path.startswith("_next/static/") else
                                      "public, max-age=86400" if path.startswith("food/") else "no-cache")
        return r

# compress only the static site: chat, order events and /mcp stream and must never be buffered
mcp_app.mount("/", GZipMiddleware(Site(directory="web", html=True), minimum_size=500))
app.mount("/", mcp_app)     # must be last: serves /mcp and the website
