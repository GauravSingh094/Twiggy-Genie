# Product Requirements: Twiggy Genie

**Author:** Gaurav Singh · **Status:** Built and tested on one computer. Not online yet, and not yet run with a real AI

## 1. The problem
A user should be able to say *"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"* in any MCP client or in Twiggy's own chat, and get a safe, correct order every time.

## 2. What we build
| Piece | Purpose |
|---|---|
| Commerce API | Restaurants, menus, carts, orders, order status |
| MCP server | The same features as 8 tools at `/mcp`, with a bearer token per user |
| Genie | Twiggy's web chat, using the same 8 tools, with a live cart |

## 3. Main goal
**The AI may make mistakes. The backend must not.** Every safety rule is checked in code, so it holds for Genie, Claude, Cursor and the judges' client alike.

## 4. Requirements and "done when"
| ID | Requirement | Done when |
|---|---|---|
| M1 | Auth and profile | Sign up, log in, edit address, diet, allergens and budget. User A can never read or change User B's cart or order |
| M2 | Commerce API | Cuisine, veg, price, rating and ETA filters are correct. Status moves PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Closed restaurants cannot take orders |
| M3 | MCP server | All 8 tools have typed input and output, and work in a real client. `place_order` fails without a valid, unexpired confirmation id |
| M4 | Genie agent | Handles "make it two" and "swap the paneer". Asks one question when unclear. Always previews and waits for "yes" |
| M5 | Guardrails in code | No allergen or diet break is possible through any route. Asks again above ₹2,000. Ignores instructions hidden in data |
| M6 | Evals | One command runs all 40 intents and reports success, violations, tool calls, latency and cost |
| G1 | Streaming and tool trace | Replies stream, and each tool call is shown in plain words |
| G2 | Preference memory | Genie can suggest "your usual" from past orders |
| G3 | Live tracking | Status changes appear in the chat without a refresh |
| B1–B3 | Bonus | Hinglish, time-of-day suggestions, voice |

## 5. Dataset traps
The dataset contains deliberate traps. We found 32 points to handle, listed with their status in [Traps.md](Traps.md).

**Main decision:** the dataset rows, ids and original files stay unchanged, because the judges' tests use them. We remove the **danger**, not the rows.
- Hidden AI instructions are reported at import and never stored.
- Closed restaurants stay in the database, are hidden from search and can't take orders.
- Requests for things that don't exist get an honest answer. All 40 sample intents are analysed in [Intents.md](Intents.md).

## 6. Assumptions
The brief is silent on these. Each can be changed in one place.

1. **Budget is a soft limit.** Intent 5 has a ₹400 budget and an order for 10 biryanis, and expects a second question, not a refusal. So going over the profile budget triggers a second confirmation.
2. **A limit said in the request is hard.** "Under ₹300" means ₹299 or less, "up to ₹300" includes ₹300. The server saves it as `max_total` and refuses a bigger cart at edit, preview and order. A new limit from the user replaces it.
3. **No delivery fee or tax.** Total = price × quantity.
4. **Travel speed is 25 km/h.**
5. **If the token gives only a city, the address is the city centre** (the average position of that city's restaurants).
6. **Only `is_open` blocks an order.** `open_hours` is shown and used for ranking, not enforced, because the README defines closed as `is_open: false`.
7. **One restaurant per cart.**
8. **"Spicy" means level 4 or 5. "Light" means level 0 or 1.**

## 7. Not building
Real payments, a restaurant dashboard, a rider app, weather suggestions and group orders. Group orders need shared carts with several people's allergies, which is a lot of risk for a bonus. A short design is in [Plan.md](Plan.md) in case time is left.

## 8. Risks
| Risk | Response |
|---|---|
| Server asleep when judges connect | Use hosting that does not sleep, and monitor `/health` |
| LLM quota runs out | Keep a second provider's key ready ([Integration.md](Integration.md)) |
| An external AI client confirms by itself | The server cannot see whether a human said yes. See the known limit in [MCP.md](MCP.md) |
| Time runs out | Follow the cut order in [Plan.md](Plan.md) |
