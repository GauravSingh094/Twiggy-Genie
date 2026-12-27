# Twiggy Genie

Order food safely through a web app, REST API, or any MCP-compatible AI client (Claude, Cursor, etc.).

Say something like *"something spicy under ₹300, no peanuts, I'm vegetarian"* — Genie finds safe dishes, updates your cart, shows a preview, and waits for an explicit confirmation before placing the order.

All safety rules (diet, allergens, restaurant status, city, price caps, and confirmation checks) are enforced in Python and Postgres, not just in prompts.

## Architecture

Everything runs as a single FastAPI service that serves:
- **Web app:** Next.js (App Router, TypeScript) exported to `web/` and served directly by FastAPI (no CORS setup or separate frontend deployment)
- **REST API:** `/api/*` for auth, search, cart, orders, live SSE tracking, and chat streaming
- **MCP server:** `/mcp` built with the official `mcp` SDK v2 (`MCPServer`, stateless streamable HTTP)
- **Database:** PostgreSQL via `psycopg` with plain SQL (`schema.sql`) and row-level cart locking
- **Agent:** OpenAI-compatible streaming loop in `app/agent.py` with automatic failover across configured providers (`LLM` through `LLM4`)

See [ARCHITECTURE.md](ARCHITECTURE.md) for details on locking, confirmation hashes, prompt-injection isolation, and trade-offs.

## MCP Tools

`search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

### Quick token & inspector check

```bash
curl -X POST https://YOUR-APP/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Pass the returned token as `Authorization: Bearer <token>` on `/mcp`:

```bash
npx @modelcontextprotocol/inspector --cli https://YOUR-APP/mcp \
  --transport http --header "Authorization: Bearer <token>" --method tools/list
```

Client config for Claude Desktop and Cursor: [docs/Integration.md](docs/Integration.md).

## Local Setup

Requires Python 3.13, Node 20+, and a PostgreSQL database.

```bash
python3.13 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env   # add DATABASE_URL, PUBLIC_URL, and at least one LLM key
```

Seed the database (creates tables on first run) and build the frontend:

```bash
.venv/bin/python -m app.seed
cd frontend && npm ci && npm run build && cd ..
.venv/bin/python -m uvicorn app.main:app --port 8000
```

Open `http://127.0.0.1:8000`. For frontend development with live reload, run `npm run dev` in `frontend/` (`http://localhost:3000`, proxies `/api` to port `8000`).

Full environment variable and deployment notes: [docs/Setup.md](docs/Setup.md).

## Tests & Evals

Run tests against a separate test database (never production):

```bash
python -m pytest -q                    # 66 backend, MCP, concurrency & failover tests (uses mock LLM)
cd frontend && npx playwright test app # 13 Playwright browser tests
python check_intents.py                # checks dataset feasibility for all 40 intents
python evals/run.py --url http://127.0.0.1:8000
```

`evals/run.py` runs all 40 intents in `data/intents.json` against a live server and saves raw JSONL and markdown reports under `evals/results/`. Pass `--price-in` and `--price-out` (USD per 1M tokens) to estimate cost per task.

Real bugs caught during live runs and the fixes applied are logged in [FAILURES.md](FAILURES.md).

## Docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — system overview, locking, and safety layers
- [FAILURES.md](FAILURES.md) — issues found in live runs and what changed
- [docs/Setup.md](docs/Setup.md) — env config, failover, and Docker deployment
- [docs/API.md](docs/API.md) — REST endpoints and error codes
- [docs/MCP.md](docs/MCP.md) — MCP tool contracts
- [docs/Agent.md](docs/Agent.md) — agent loop and confirmation gate
- [docs/Database.md](docs/Database.md) — schema and seed behavior
- [docs/Auth.md](docs/Auth.md) — password hashing, tokens, and rate limits
- [docs/Traps.md](docs/Traps.md) — security, allergen, and dataset edge cases
- [docs/Intents.md](docs/Intents.md) — expected behavior for the 40 eval intents
- [docs/Testing.md](docs/Testing.md) — test coverage and eval methodology
- [docs/Integration.md](docs/Integration.md) — Claude, Cursor, and MCP Inspector setup
- [docs/Debugging.md](docs/Debugging.md) — troubleshooting checklist
- [docs/prd.md](docs/prd.md) — requirements and assumptions

## Known Limits

- Delivery ETA is measured from the city centre.
- The dataset tracks 7 allergens (`dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish`). Other allergies are matched against dish names only, with a warning.
- Rate limits are in-memory, so run a single server worker.
- The server enforces a code-level confirmation gate in Genie, but cannot verify whether a human actually said "yes" inside an external AI client.
