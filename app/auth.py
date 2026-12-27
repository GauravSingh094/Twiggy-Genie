import hashlib, re, secrets, time
from collections import defaultdict
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import HTTPException, Request
from app.db import call
from app.rules import CITIES, clean_allergens

ph = PasswordHasher()
DUMMY = ph.hash("not a real password")
DAYS = {"web": 7, "eval": 7, "mcp": 30}
hits = defaultdict(list)     # shortcut: limits live in memory, move to Redis if you run 2+ processes

def limit(key, per_minute):
    now = time.time()
    hits[key] = [t for t in hits[key] if t > now - 60] + [now]
    if len(hits[key]) > per_minute:
        raise HTTPException(429, "Too many requests. Wait a minute.")

def sha(token):
    return hashlib.sha256(token.encode()).hexdigest()

def new_token(con, user_id, kind):
    token = secrets.token_urlsafe(32)
    con.execute("DELETE FROM api_tokens WHERE expires_at < now()")
    con.execute("INSERT INTO api_tokens (token_hash, user_id, kind, expires_at) VALUES (%s,%s,%s, now() + make_interval(days => %s))",
                (sha(token), user_id, kind, DAYS[kind]))
    return token

def find_user(con, token):
    row = con.execute("SELECT user_id FROM api_tokens WHERE token_hash = %s AND expires_at > now()", (sha(token),)).fetchone()
    return row and row["user_id"]

def create_user(con, email, password, p):
    row = con.execute("""INSERT INTO users (email, password_hash, city, address, lat, lng, diet, allergens, budget)
                         VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (email) DO NOTHING RETURNING id""",
                      (email, password and ph.hash(password), p.city, p.address or f"{p.city} city centre", *CITIES[p.city],
                       p.diet, clean_allergens(p.allergens), p.budget)).fetchone()
    if not row:
        raise HTTPException(409, "This email already has an account. Log in instead.")
    con.execute("INSERT INTO carts (user_id) VALUES (%s)", (row["id"],))
    return row["id"]

def check_password(con, email, password):
    row = con.execute("SELECT id, password_hash FROM users WHERE email = %s", (email,)).fetchone()
    try:
        ph.verify(row and row["password_hash"] or DUMMY, password)
    except VerificationError:
        row = None
    if not row or not row["password_hash"]:
        raise HTTPException(401, "Wrong email or password.")
    return row["id"]

def valid_email(email):
    email = email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email.")
    return email

def get_token(request: Request):
    header = request.headers.get("authorization", "")
    return header[7:] if header.lower().startswith("bearer ") else request.cookies.get("session", "")

def current_user(request: Request):
    user_id = call(find_user, get_token(request))
    if not user_id:
        raise HTTPException(401, "Log in first.")
    return user_id
