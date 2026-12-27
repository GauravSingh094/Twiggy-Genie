import { defineConfig } from "@playwright/test";

// Runs against the built site served by FastAPI (npm run build first), on the test database with the pretend AI.
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  use: { channel: "chrome", baseURL: "http://127.0.0.1:8130", viewport: { width: 1280, height: 800 } },
  webServer: { command: "sh e2e/serve.sh", url: "http://127.0.0.1:8130/health", reuseExistingServer: false, timeout: 60_000 },
});
