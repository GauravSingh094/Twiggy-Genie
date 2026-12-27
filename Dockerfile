# 1. build the website with Node; only the exported files leave this stage
FROM node:24-slim AS site
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx next build

# 2. the Python server, with the built site in web/; no Node and no node_modules here
FROM python:3.13-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
COPY --from=site /frontend/out ./web
RUN useradd app
USER app
# creates the tables on the first start, then updates the dishes and starts one server process
CMD ["sh", "-c", "python -m app.seed && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --forwarded-allow-ips='*'"]
