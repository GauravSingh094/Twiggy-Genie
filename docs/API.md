# REST API

**Author:** Gaurav Singh. Used by the Genie website. AI clients use [MCP.md](MCP.md).

- Base path: `/api`. JSON in and out. Interactive docs at `/docs`.
- Auth: session cookie, or `Authorization: Bearer <token>`.
- The user always comes from the token. **No endpoint accepts a user id.**

## 1. Required by the judges
### `POST /api/eval/token`
Creates a **new** user every time. No login needed.

```json
{"diet": "jain", "allergens": ["peanut"], "city": "Mumbai", "budget": 500}
```
```json
{"token": "…"}
```
| Field | Rule |
|---|---|
| `diet` | `veg`, `jain`, `eggetarian` or `nonveg` |
| `allergens` | List, may be empty. Common names are converted (`milk` → `dairy`) |
| `city` | One of the 6 cities, any letter case |
| `budget` | Optional positive integer |

Several sample intents have no budget, so it must stay optional. Token life: 7 days.

## 2. Account
| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/signup` | Create an account and log in |
| POST | `/auth/login` | Log in |
| POST | `/auth/logout` | Delete the current token |
| GET / PUT | `/me` | Read or change the profile |
| POST | `/me/token` | Create an MCP token, shown once |
| DELETE | `/me/token` | Cancel all of the user's MCP tokens |

## 3. Restaurants
| Method | Path | Purpose |
|---|---|---|
| GET | `/restaurants` | Search with filters |
| GET | `/restaurants/{id}/menu` | Dishes that are safe for this user |

Search filters: `query`, `cuisine`, `veg_only`, `max_price`, `min_rating`, `max_eta_minutes`, `min_spice`, `max_spice`, `avoid_allergens`, `diet`, `sort` (`rating`, `price`, `eta`), `limit`.

Places serving now come first. Each result has `open_hours` and `opens_now`. A restaurant outside its hours can still be ordered from if `is_open` is true, and the user is told the hours.

**ETA = longest prep time in the cart + travel time**, rounded up. Travel = straight-line distance at 25 km/h.

## 4. Cart and orders
| Method | Path | Purpose |
|---|---|---|
| GET | `/cart` | View the cart |
| POST | `/cart/items` | Add, change, swap or remove a dish |
| DELETE | `/cart` | Empty the cart |
| POST | `/orders/preview` | Get a summary and confirmation id |
| POST | `/orders` | Place, using the confirmation id |
| GET | `/orders`, `/orders/{id}` | History, status and timeline |
| POST | `/orders/{id}/cancel` | Cancel before preparation starts |
| GET | `/orders/{id}/events` | Live status (SSE) |

### Order status
| Status | Starts after | Can cancel? |
|---|---|---|
| PLACED | 0 s | Yes |
| ACCEPTED | 60 s | Yes |
| PREPARING | 120 s | No |
| OUT_FOR_DELIVERY | 240 s | No |
| DELIVERED | 360 s | No |

These are demo speeds. `eta_minutes` still shows the realistic time.

## 5. Chat
| Method | Path | Purpose |
|---|---|---|
| POST | `/chat` | Send `text` and `last_seen_message_id`, get a stream (SSE) |
| GET / DELETE | `/chat` | Read or clear history. Clearing also cancels a waiting confirmation |

Stream events: `text`, `tool_start`, `tool_end`, `cart`, `preview`, `order`, `done` (message id, tool calls, token usage), `error`.

## 6. Other
`GET /health` returns `{"ok": true}` after a small database query.

## 7. Errors
Business refusals use the same `code` and `message` as the MCP tools.

| HTTP | When |
|---|---|
| 401 | Missing, wrong or expired token |
| 404 | Not found, **or belongs to someone else** |
| 409 | A rule refused it, such as `ALLERGEN_BLOCKED` or `RESTAURANT_CLOSED` |
| 422 | Wrong input |
| 429 | Too many requests |

```json
{"ok": false, "code": "ALLERGEN_BLOCKED", "message": "Prawn Curry contains shellfish, which you avoid."}
```
