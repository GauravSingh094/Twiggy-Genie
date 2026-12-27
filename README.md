# Twiggy Genie

Order food safely from any AI assistant. Built by **Gaurav Singh**.

> **Before submitting:** replace every `TODO` below. Do not leave one in the final repo.

- **Live app:** TODO
- **MCP endpoint:** TODO`/mcp`
- **Demo video (2 min):** TODO

## What it does
Say *"something spicy under ₹300, no peanuts, I'm vegetarian"* in Genie, Claude or Cursor. Twiggy finds a safe dish, shows the cart, waits for "yes" and then orders.

**The safety rules are in the backend, not the prompt.** No AI client can add a dish that contains a listed allergen, break the user's diet, or order without a valid confirmation id.

## Get a test token
```bash
curl -X POST https://YOUR-APP/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Use the returned token as `Authorization: Bearer <token>` on `/mcp`.

## Try it in MCP Inspector
```bash
npx @modelcontextprotocol/inspector --cli https://YOUR-APP/mcp \
  --transport http --header "Authorization: Bearer <token>" --method tools/list
```
Claude and Cursor setup: [Integration.md](docs/Integration.md)

## Tools
`search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

## Eval results
Run on TODO (date) with TODO (model). Command: `python evals/run.py`

| Metric | First run | Final run |
|---|---|---|
| Task success | TODO / 40 | TODO / 40 |
| Constraint violations | TODO | TODO |
| Average tool calls | TODO | TODO |
| Latency p50 / p95 | TODO | TODO |
| Average cost per task | TODO | TODO |

**One failure and what I changed:** TODO. Failures that remain: TODO.

## Run it locally
See [Setup.md](docs/Setup.md). Tests: `python -m pytest -q` (66 tests, no AI key needed) and `npx playwright test app` in `frontend/` (13 browser tests with the pretend AI). The website is a Next.js app in `frontend/`, exported to `web/` and served by FastAPI.

## Documents
| Topic | File |
|---|---|
| Requirements and assumptions | [prd.md](docs/prd.md) |
| Architecture | [ARCHITECTURE.md](ARCHITECTURE.md) |
| All 40 intents and other scenarios | [Intents.md](docs/Intents.md) |
| Dataset traps and status | [Traps.md](docs/Traps.md) |
| Final checklist | [Checklist.md](docs/Checklist.md) |
| Build plan | [Plan.md](docs/Plan.md) |
| Features | [Feature.md](docs/Feature.md) |
| Database | [Database.md](docs/Database.md) |
| REST API | [API.md](docs/API.md) |
| MCP tools | [MCP.md](docs/MCP.md) |
| Login and tokens | [Auth.md](docs/Auth.md) |
| Agent | [Agent.md](docs/Agent.md) |
| Web design | [Design.md](docs/Design.md) |
| Clients and hosting | [Integration.md](docs/Integration.md) |
| Tests and evals | [Testing.md](docs/Testing.md) |
| Debugging | [Debugging.md](docs/Debugging.md) |

## AI assistance
TODO: state honestly how AI tools were used, following the rules of the round.

## Known limits
- Delivery distance is measured from the city centre.
- Twiggy's data covers 7 allergens. Others are matched by dish name only, with a warning.
- The server cannot prove that a human said "yes" inside someone else's AI client.
