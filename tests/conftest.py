import os, subprocess, sys, time
import httpx, pytest
from dotenv import load_dotenv

load_dotenv()
os.environ["NO_PROXY"] = "127.0.0.1"
BASE, LLM = "http://127.0.0.1:8123", "http://127.0.0.1:8124"
NO_REAL_AI = {f"LLM{n}_{k}": "" for n in (2, 3, 4) for k in ("BASE_URL", "API_KEY", "MODEL")}     # never call a real provider from .env

def start(app, port, **env):
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", app, "--port", str(port), "--log-level", "warning"], env={**os.environ, **env})
    for _ in range(100):
        try:
            httpx.get(f"http://127.0.0.1:{port}/health"); return p
        except httpx.ConnectError:
            time.sleep(0.1)
    raise RuntimeError(f"{app} did not start")

@pytest.fixture(scope="session")
def server():
    ps = [start("tests.fake_llm:app", 8124),
          start("app.main:app", 8123, PORT="8123", PUBLIC_URL="https://twiggy.example.com", LLM_BASE_URL=LLM + "/v1", LLM_API_KEY="x", LLM_MODEL="fake",
                **NO_REAL_AI)]
    yield BASE
    for p in ps:
        p.terminate(); p.wait()

@pytest.fixture
def four(server):
    """A fresh server with 4 pretend providers, models fake1 to fake4, so no failure is remembered from another test."""
    env = {f"LLM{n}_{k}": v for i, n in enumerate(("", 2, 3, 4), 1) for k, v in (("BASE_URL", LLM + "/v1"), ("API_KEY", "x"), ("MODEL", f"fake{i}"))}
    p = start("app.main:app", 8125, PORT="8125", PUBLIC_URL="https://twiggy.example.com", **env)
    yield "http://127.0.0.1:8125"
    p.terminate(); p.wait()
    httpx.put(LLM + "/modes", json={})
