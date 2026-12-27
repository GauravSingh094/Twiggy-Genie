#!/bin/sh
# FastAPI on 8130 with the TEST database and the pretend AI on 8131. Never calls a real AI provider.
cd "$(dirname "$0")/../.."
export DATABASE_URL=postgresql:///twiggy_test PUBLIC_URL=http://127.0.0.1:8130 PORT=8130 NO_PROXY=127.0.0.1
export LLM_BASE_URL=http://127.0.0.1:8131/v1 LLM_API_KEY=x LLM_MODEL=fake
for n in 2 3 4; do export LLM${n}_BASE_URL= LLM${n}_API_KEY= LLM${n}_MODEL=; done
.venv/bin/python -m uvicorn tests.fake_llm:app --port 8131 --log-level warning &
trap 'kill $!' EXIT
.venv/bin/python -m uvicorn app.main:app --port 8130 --log-level warning
