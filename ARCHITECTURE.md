# Architecture

**Author:** Gaurav Singh

## 1. The big picture
```mermaid
flowchart LR
  U[User browser] --> G[Genie web app]
  G -->|chat, SSE| A[Genie agent]
  C[Claude, Cursor, Inspector] -->|bearer token| M["MCP server /mcp"]
  A -->|same 8 tools, user's token| M
  A --> L[LLM provider]
  G -->|REST| API[Commerce API]
  M --> S[commerce.py + rules.py]
  API --> S
  S --> DB[(Postgres)]
```
Every route to an order passes through **`commerce.py` and `rules.py`**. There is no second path, so there is no way around the safety rules.

## 2. Stack
| Part | Choice | Why |
|---|---|---|
| Backend | Python 3.13, FastAPI | Typed, small, easy to explain |
| MCP | Official `mcp` SDK **v2** | v1 tutorials use `FastMCP`, which v2 replaced with `MCPServer` |
| Database | Postgres (Neon or Supabase) | Transactions and row locks protect order placing |
| DB access | `psycopg` with plain SQL | No ORM to learn or explain |
| Agent | A short loop with the `openai` SDK | Works with any OpenAI-compatible provider by changing the base URL |
| Frontend | Plain HTML, CSS and JavaScript | Three small files, no build step, served by FastAPI |

**One deployment.** FastAPI serves the API, `/mcp` and the web app from one address. The Docker build has a Node stage that builds the Next.js export; only the exported files reach the Python image. Hashed files are cached for a year, photos for a day, HTML is always checked; only the static site is compressed, so chat, order events and `/mcp` still stream. That means no CORS setup, no cross-site cookies and one thing to keep awake.

**The website.** Plain white pages: home (Genie box, cuisines, fast dishes, restaurants), a restaurant page, cart and review, live tracking, orders and profile. Genie is a side panel on every page (full screen on phones) and fills the same cart as the pages. The site only shows what the API returns: `GET /api/city` gives each restaurant's safe dish count, lowest price and fastest dish, and the chat stream sends a `dishes` event with the dishes a search found, so the dish cards in the chat come from the server, never from the AI's text.

## 3. Folders
```
twiggy-genie/
├── app/
│   ├── main.py          REST routes, chat stream, website
│   ├── mcp_server.py    the 8 tools: inputs and outputs only
│   ├── commerce.py      search, cart, preview, order, track, cancel
│   ├── rules.py         diet, allergens, ETA, hours, status (pure functions)
│   ├── agent.py         Genie loop and the confirmation gate
│   ├── auth.py          passwords, tokens, limits
│   ├── db.py            connection pool
│   └── seed.py          creates tables, loads the dataset, reports suspicious text
├── frontend/            Next.js website (App Router, TypeScript, plain CSS), exported to web/
│   ├── components/      App (header, routes, cart), Home, Restaurant, CartPage, Track, Orders, Profile, Chat (Genie panel), Auth
│   ├── lib/api.ts       fetch helper and the chat event reader
│   ├── public/food/     46 dish photos and the dosa hero (see docs/Images.md)
│   └── e2e/             Playwright tests with the pretend AI
├── web/                 the built website (made by `npm run build`, not edited by hand)
├── web-old/             the old plain site, kept as a backup
├── tests/               66 tests, with a pretend AI for the chat
├── evals/run.py         all 40 intents against a running server
├── check_intents.py     what the data allows for each intent
├── data/                original dataset files
├── schema.sql, requirements.txt, Dockerfile, .env.example
└── docs/
```

## 4. Safety rules (`app/rules.py`)
One function, `block_reason`, decides if a dish is safe. Search, menu, add to cart, preview **and** place all call it.

The code is in [app/rules.py](app/rules.py), with tests in [tests/test_rules.py](tests/test_rules.py).

### Where each rule runs
| Rule | Search / menu | Add to cart | Preview | Place |
|---|:-:|:-:|:-:|:-:|
| Allergen | ✓ | ✓ | ✓ | ✓ |
| Diet | ✓ | ✓ | ✓ | ✓ |
| Restaurant open | ✓ | ✓ | ✓ | ✓ |
| Same city | ✓ | ✓ | ✓ | ✓ |
| Stated limit (`max_total`) | `max_price` per dish | ✓ | ✓ | ✓ |
| Second confirmation | | | flags it | ✓ |
| Valid confirmation id | | | creates it | ✓ |

It is checked again at place time because the profile, the cart or the restaurant can change after the preview.

## 5. How an order is placed
```mermaid
sequenceDiagram
  participant U as User
  participant AI as AI client
  participant S as Server
  U->>AI: Something spicy under ₹300
  AI->>S: search_restaurants
  AI->>S: add_to_cart
  AI->>S: preview_order(max_total=300)
  S-->>AI: summary + confirmation_id (10 minutes)
  AI->>U: Shows the cart. Shall I order?
  U->>AI: yes
  AI->>S: place_order(confirmation_id)
  S->>S: lock id, re-check cart, rules, expiry
  S-->>AI: PLACED + order_id
```

## 6. Decisions to explain in the walkthrough

**Why does the confirmation id live in code?**
A prompt is a request, and the model can ignore it or be tricked. The id is a random value the model cannot guess. The server stores it with the user, a hash of the cart, the total and an expiry. If anything changes, the order fails, whatever the model says.

**How is double ordering prevented?**
Three things. Every cart and order function locks the **cart first**, so calls for one user wait for each other and cannot deadlock. A new preview cancels older ones, so only the latest can be used. And `orders.confirmation_id` is unique in the database. The tests run 10 calls at once, and two previews at once: both create exactly 1 order.

**What if the AI forgets something the user said?**
An allergy, a stricter diet or a price limit said in chat is saved on the cart by the server. It is saved even when that call is refused, and it applies until the order is placed or the cart is emptied.

**How does the agent decide to ask or act?**
It asks only if a missing detail would change what gets ordered. Ordering itself is not the AI's decision: the AI is **never given** `place_order`. Code places the order after a clear yes to a preview the user has seen. See [Agent.md](docs/Agent.md).

**Why no background worker for order status?**
Status is calculated from the time since the order was placed. It survives restarts and cannot get stuck. This is the simulator.

**Why are descriptions not stored?**
The injections are a deliberate part of the test, so we handle them in three layers:
1. **Detect:** the import reports any description that is not the normal sentence.
2. **Isolate:** that text is never stored or sent to an AI. A list of banned phrases could miss a new attack.
3. **Contain:** even if an attack reaches the AI, no tool can skip a confirmation or change the address. A test lets an attack through on purpose to prove this.

All 32 traps and their status are in [Traps.md](docs/Traps.md).

## 7. Known limits
- An external client can call `preview_order` and `place_order` without asking its human. Genie blocks this with its own gate, but the server cannot verify it for other clients.
- All users in a city start at the city centre, so ETA is approximate.
- Rate limits are kept in memory, which is correct for one server process only.
