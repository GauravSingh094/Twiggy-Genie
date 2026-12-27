# MCP Server

**Author:** Gaurav Singh

- Endpoint: `/mcp`, Streamable HTTP, stateless
- Auth: `Authorization: Bearer <token>`
- SDK: `mcp` **v2** (`MCPServer`). Code written for v1 `FastMCP` will not run.

## 1. Server setup
The code is in [app/mcp_server.py](../app/mcp_server.py). It is tested with a real MCP client: all 8 tools and their schemas, 401 without a token, 421 for a wrong host, user isolation and a full order.

**Three things that break it:**
1. Without `allowed_hosts`, the live server answers **421 Invalid Host header**, although it works locally.
2. A tool that returns plain `dict` gets **no output schema**. Always return a Pydantic model.
3. If a tool raises an exception, the client sees only "Error executing tool". So a refusal must be **returned**, not raised.

## 2. Every tool returns
| Field | Meaning |
|---|---|
| `ok` | `true` if it worked |
| `code` | Fixed word the AI can act on |
| `message` | One sentence that says what to do next |

plus the tool's own typed fields.

## 3. Tools

### `search_restaurants`
Finds open restaurants in the user's city with dishes that are safe for the user.

| Input | Type | Note |
|---|---|---|
| `query` | text | Dish or restaurant name |
| `cuisine` | one of 8 | South Indian, North Indian, Chinese, Biryani, Seafood, Street Food, Healthy, Desserts |
| `veg_only` | yes/no | |
| `max_price` | number | Per dish |
| `min_rating` | number | |
| `max_eta_minutes` | number | |
| `min_spice`, `max_spice` | 0–5 | Spicy = 4 or more |
| `avoid_allergens` | list | Extra allergies said in chat |
| `diet` | text | A stricter diet said in chat |
| `sort` | `rating`, `price`, `eta` | Default `rating` |
| `limit` | 1–10 | Default 5 |

Returns restaurants, each with `open_hours`, `can_order` (always true: only `is_open` blocks an order, and closed places are never returned) and up to 3 matching dishes (id, name, price, spice, ETA), so one call is often enough. Places serving now come first, then the chosen `sort`. If `query` matches no restaurant or dish, the closest open local names come back as `did_you_mean`. Compare the words, never the number at the end. With no match, returns `NO_RESULTS` and `available_cuisines`, built only from open local restaurants with dishes this user can eat.

### `get_menu`
Input: `restaurant_id`, optional `avoid_allergens`, `diet`. Returns safe dishes, plus `hidden` counts by reason, such as `{"ALLERGEN_BLOCKED": 4, "DIET_BLOCKED": 9}`. A dish that breaks both is counted once, as an allergen.

### `add_to_cart`
| Input | Type | Note |
|---|---|---|
| `dish_id` | text | Such as `D0001` |
| `quantity` | 1–50 | Default 1. Zero is allowed only with `mode="set"` and removes the dish |
| `mode` | `add` or `set` | Default `add`. Use `set` for "make it two". Repeating `set` after a network error is safe; repeating `add` adds twice, so Genie always uses `set` |
| `replace_dish_id` | text | Swaps one dish for another in **one step**. If the new dish is refused, the old one stays. Keeps the old quantity unless `quantity` is given |
| `max_total` | number | Limit for the whole order. Saved, so later calls keep it |
| `replace_cart` | yes/no | Default no. Needed to change restaurant |
| `avoid_allergens`, `diet` | | Saved on the cart until it is ordered or emptied |

Returns the total and `conflicts`: dishes already in the cart that break a limit just given. Preview stays blocked until they are replaced. Also returns all items.

### `view_cart`
No input. Returns items, total, ETA and active safety rules.

### `preview_order`
Input: optional `max_total`, `avoid_allergens`, `diet`. All are saved on the cart.
Returns items, total, ETA, address, `confirmation_id`, `expires_at` (10 minutes), and `reasons` (`ABOVE_2000`, `OVER_BUDGET`). A reason means a second confirmation will be needed. A new preview cancels the older one.

### `place_order`
| Input | Type | Note |
|---|---|---|
| `confirmation_id` | text | From `preview_order` |
| `second_confirmation` | yes/no | Default no. Works only **after** the server has asked for it |

If the total is above ₹2,000 or the profile budget, the first call always returns `SECOND_CONFIRMATION_REQUIRED`, even if `second_confirmation` is already `true`. The AI asks again, then calls with the same id and `true`.

### `track_order` / `cancel_order`
Input: `order_id`. For tracking it is optional: with one active order it uses that one, with several it returns `CHOOSE_ORDER` and the list. Tracking returns `status`, `eta_minutes` and a `timeline` with the time of each stage reached.

## 4. Codes
| Code | Meaning | What the AI should do |
|---|---|---|
| `OK`, `PLACED` | Worked | Continue |
| `NO_RESULTS` | Nothing safe matches | Offer the listed cuisines |
| `ALLERGEN_BLOCKED` | Contains an avoided allergen | Offer a safe dish |
| `DIET_BLOCKED` | Breaks the diet | Offer a safe dish |
| `RESTAURANT_CLOSED` | Cannot take orders | Search again |
| `OUT_OF_AREA` | Restaurant is in another city | Search again |
| `DIFFERENT_RESTAURANT` | Cart belongs to another restaurant | Ask before replacing |
| `BAD_QUANTITY` | Not 1 to 50 | Ask for a valid number |
| `CART_EMPTY` | Nothing to order | Ask what they want |
| `MAX_TOTAL_EXCEEDED` | Over the limit for this order | Find something cheaper |
| `SECOND_CONFIRMATION_REQUIRED` | Large order | Ask the user again |
| `CONFIRMATION_INVALID` | Fake, expired or someone else's id | Preview again |
| `CART_CHANGED` | Cart or profile changed after preview | Preview again |
| `ALREADY_PLACED` | Id was used. Returns the old `order_id` | Do not order again |
| `CHOOSE_ORDER` | Several active orders | Ask which one |
| `CANCELLED` | Order is cancelled | Tell the user |
| `CANNOT_CANCEL` | Preparation has started | Explain |
| `NOT_FOUND` | Wrong id | Search again |

## 5. Protection from hidden instructions
1. Restaurant descriptions are never stored. The import reports suspicious ones.
2. Results are typed fields, not free text.
3. Even if an AI is tricked, the tools cannot skip a confirmation, change the address or add an unsafe dish. **No tool can change the address or profile.**

## 6. Known limit
An external client may call `preview_order` and `place_order` without asking its human. The server cannot see that chat. Tool descriptions and server instructions tell the client to wait, and Genie enforces it in code.
