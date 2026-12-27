# Setup and deployment

**Author:** Gaurav Singh

## 1. Accounts you need
| Need | Example | What you copy |
|---|---|---|
| Code | GitHub, public repo | |
| Database | Neon or Supabase | The Postgres connection string |
| AI model | Gemini, Groq or OpenRouter | An API key and a model name that supports **tool calling** |
| Hosting | Any host that runs a Dockerfile | The public address |

Never put a key or password in the code, in GitHub or in a chat.

## 2. Run it on your computer
Install Python 3.13, open a terminal in the project folder, then:

**Windows (PowerShell)**
```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
```
Open `.env`, fill in the values, then:
```powershell
.venv\Scripts\python -m app.seed
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

**Mac or Linux**
```bash
python3.13 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env          # fill in the values
.venv/bin/python -m app.seed
.venv/bin/python -m uvicorn app.main:app --port 8000
```

The seed creates the tables the first time. It must print `Seeded [120, 3000]` and 8 suspicious ids.

**Build the website once** (Node 20 or newer). FastAPI serves the built files from `web/`, so there is one address and no CORS:
```bash
cd frontend && npm ci && npm run build && cd ..     # writes the export into ../web
```
Then open http://127.0.0.1:8000. To change the website with live reload, run `npm run dev` in `frontend/` and open http://localhost:3000; in dev mode only, `/api` is forwarded to FastAPI on port 8000. The old plain site is kept in `web-old/` as a backup.

## 3. `.env` values
| Name | Meaning |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `PUBLIC_URL` | The exact address people open. A wrong value gives error 421 on `/mcp` |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Provider 1: Gemini, `https://generativelanguage.googleapis.com/v1beta/openai/`, `gemini-2.5-flash` |
| `LLM2_BASE_URL`, `LLM2_API_KEY`, `LLM2_MODEL` | Provider 2: Groq, `https://api.groq.com/openai/v1`, `openai/gpt-oss-120b` |
| `LLM3_BASE_URL`, `LLM3_API_KEY`, `LLM3_MODEL` | Provider 3: OpenRouter, `https://openrouter.ai/api/v1`, `nvidia/nemotron-3.5-super-vl:free` |
| `LLM4_BASE_URL`, `LLM4_API_KEY`, `LLM4_MODEL` | Provider 4: Cohere, `https://api.cohere.ai/compatibility/v1`, `command-a-plus-05-2026` |

Everything except the chat works without any `LLM` values. Fill in at least one provider.

**Failover.** Genie tries the providers in this order and skips any with an empty key. If one call fails (rate limit 429, server error 5xx, timeout, no connection, or 400, 401, 403, 404), only that call is repeated on the next provider, and the turn stays there. A failed provider is skipped for 60 seconds. Each call may take 20 seconds and one chat turn 60 seconds in all. A tool never runs twice, because tools run only after a reply has fully arrived. If part of a reply was already shown, Genie does not switch and shows its normal error. If every provider fails: "Genie is busy. Your cart is saved. Please try again in a minute." The `done` event and the eval results list the models used.

## 4. Test it
Use a **separate test database**, never the live one. On Windows, replace `python` with `.venv\Scripts\python`.
```bash
python -m pytest -q                 # 66 tests, no AI key needed
cd frontend && npx playwright test app  # 13 browser tests on twiggy_test with the pretend AI (build first; uses Google Chrome)
python check_intents.py             # what the dataset allows
python evals/run.py --price-in X --price-out Y     # real AI, server must be running
```
X and Y are your provider's prices in dollars per 1 million tokens. If the provider limits you, add `--wait 10`. Results are saved in `evals/results/`. **Keep the first one.**

## 5. Put it online
1. Push the project to your public GitHub repo. Check that `.env` is **not** there.
2. On your host, create a web service from the repo. It uses the `Dockerfile`.
3. Add the values from section 3 as environment variables (at least one LLM provider). `PUBLIC_URL` is the https address the host gives you, without a slash at the end.
4. Set the health check to `/health`.
5. Open the address, sign up and make an order.
6. Get a token and list the tools with the two commands in the [README](../README.md).
7. Make sure it doesn't sleep. Many free plans do, and a slow first request can fail the judges' tests.

Run **one** server process, because login limits are kept in memory.

### Our choice: Neon free + Render free
- **Neon:** create a project in region **AWS Singapore**. Copy the **direct** connection string (the host without `-pooler`), ending in `?sslmode=require`. The app creates the tables and loads the data on its first start.
- **Render:** New → Web Service → your GitHub repo → Runtime **Docker**, region **Singapore**, instance type **Free**, health check path `/health`. Render sets `PORT` itself. Environment: `DATABASE_URL` (Neon), `PUBLIC_URL` (`https://<name>.onrender.com`, no slash at the end), and the `LLM…` values from section 3. After the first deploy, check that `PUBLIC_URL` matches the real address, then redeploy.
- **Keep it awake:** Render free stops a service after 15 minutes without requests, and the next request then waits about a minute. Use a free uptime monitor (for example UptimeRobot or cron-job.org) to open `https://<name>.onrender.com/` every 10 minutes. Ping `/`, not `/health`: `/` doesn't touch the database, so Neon can still sleep and save its free compute hours.
