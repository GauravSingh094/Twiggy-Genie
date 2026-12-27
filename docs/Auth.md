# Auth

## 1. One token system for everything
The website, the MCP server and the eval API use the same kind of token: a random string.

| | Website | MCP client | Eval client |
|---|---|---|---|
| How you get it | Log in | Profile → Create MCP token | `POST /api/eval/token` |
| How it is sent | `HttpOnly` cookie | Bearer header | Bearer header |
| Life | 7 days | 30 days | 7 days |
| How to cancel | Log out | Profile → Cancel MCP tokens | Expires |

**Why not JWT?** A random token can be cancelled immediately by deleting its row, and there is no signing key to leak.

## 2. Tokens
```python
import hashlib, secrets

def new_token():
    token = secrets.token_urlsafe(32)
    return token, hashlib.sha256(token.encode()).hexdigest()
```
Save only the hash. Show the token to the user once. To check a request, hash the received token and find a row that has not expired.

## 3. Passwords
- Hash with Argon2 (`argon2-cffi`). Minimum 8 characters.
- Wrong email and wrong password give the **same** message, so nobody can test which emails exist. Run a dummy hash check when the email is unknown, so timing doesn't reveal it either.
- Save emails in lower case.
- Eval users have no password, so nobody can log in as them.

## 4. Cookie
`HttpOnly`, `Secure` (on the live site), `SameSite=Lax`. Together with JSON-only POST requests, this blocks cross-site form attacks.

## 5. MCP token check
See `Verifier` in [app/mcp_server.py](../app/mcp_server.py). It finds the user by the token hash on every request, and returns nothing for a wrong or expired token, so the SDK sends 401.

## 6. User isolation
1. The user id comes only from the token. No tool or endpoint accepts one.
2. Every cart, confirmation, order and message query includes `user_id = …`.
3. Someone else's order returns "not found", not "forbidden", so ids reveal nothing.

The eval token must accept all four diets, including `eggetarian`, and an unknown allergy must give a warning, never an error (traps T11 and T12 in [Traps.md](Traps.md)). Both are tested.

A cancelled token must stop working at once, even for a client that is already connected. The server checks the token on every request.

## 7. Limits
| Endpoint | Limit |
|---|---|
| Login, sign up | 10 per minute per IP |
| Eval token | 60 per minute per IP |
| Chat | 20 messages per minute per user |

The eval endpoint is public so external clients and automated tests can provision isolated test users. It can only create a new empty user, never open an existing one.

## 8. Never
- Log tokens, passwords or `Authorization` headers
- Put a token in a URL
- Commit `.env`
