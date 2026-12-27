# Integration

**Author:** Gaurav Singh. Replace `YOUR-APP` with the live address and `TOKEN` with a real token.

## 1. MCP clients

### MCP Inspector (test here first)
The command-line form is in the [README](../README.md). This form was tested with Inspector 2.20.0. For the visual version, run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter the URL and add the `Authorization` header.

### Cursor
Add to `.cursor/mcp.json`:
```json
{
  "mcpServers": {
    "twiggy": {
      "url": "https://YOUR-APP/mcp",
      "headers": {"Authorization": "Bearer TOKEN"}
    }
  }
}
```

### Claude, option 1: custom connector
Open connector settings, add a custom connector and enter `https://YOUR-APP/mcp`. If a **Request headers** section appears, add the bearer token there. Anthropic's docs list this as beta, so it may not appear on every account. Claude connects from Anthropic's servers, so the URL must be public.

### Claude Desktop, option 2: bridge
Use this if option 1 has no header section. Add to `claude_desktop_config.json`, then restart Claude:
```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://YOUR-APP/mcp", "--header", "Authorization:${AUTH}"],
      "env": {"AUTH": "Bearer TOKEN"}
    }
  }
}
```
There is no space after `Authorization:` on purpose, as `mcp-remote` documents this for clients that split on spaces.

The Cursor and Claude setups are from documentation and have not been run against this project yet.

## 2. LLM provider
The agent uses the `openai` SDK with a custom base URL, so Gemini, Groq and OpenRouter can be swapped using three environment variables.

Choose a model by running the evals, not by reputation. It must support tool calling and streaming. Before judging, check the provider's current rate limits and keep a second provider's key ready.

## 3. Database
Neon or Supabase, using the standard Postgres connection string. Use a connection pool and check connections before use, because hosted databases can close idle ones.

## 4. Hosting
Any host that runs a Docker container works.

| Requirement | Why |
|---|---|
| Does not sleep | A slow first request could fail the judges' tests |
| Same region as the database | Each tool call makes several queries |
| HTTPS | Tokens must be encrypted |
| Supports streaming | Chat and tracking use SSE |

Steps:
1. Connect the GitHub repo.
2. Add the environment variables, with `PUBLIC_URL` set to the final address.
3. The first start creates the tables and loads the dataset.
4. Open `/health`.
5. Run the MCP Inspector command from another network.
6. Place one safe order and try one blocked dish on the live URL.
7. Set up an uptime monitor on `/health`.

### If a release goes wrong
Go back to the last working release. Never reset the live orders or users tables to fix a data problem.

### Automatic tests
[.github/workflows/test.yml](../.github/workflows/test.yml) runs the tests on every push. It has not been run on GitHub yet.

## 5. Browser features
- **Voice:** uses the browser's speech recognition and speech output. Support differs by browser, so test in Chrome and hide the mic button when it isn't available.
- **Streaming:** chat uses `fetch` because it needs POST. Tracking uses `EventSource`, which sends the login cookie automatically.
