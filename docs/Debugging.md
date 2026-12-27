# Debugging

**Author:** Gaurav Singh

## 1. Find the broken layer first
Test from the bottom up. Stop at the first failure.

1. `curl https://YOUR-APP/health` → server and database
2. `POST /api/eval/token` → auth and users
3. MCP Inspector `tools/list` → MCP and token
4. Inspector `tools/call` → business rules
5. Genie chat → LLM and agent

If step 4 works and step 5 fails, the backend is fine and the problem is in the agent.

## 2. MCP problems
| Symptom | Cause | Fix |
|---|---|---|
| **421 Invalid Host header** on the live site only | Host is not allowed | Set `PUBLIC_URL` to the exact live address |
| **401** with a correct token | Missing "Bearer ", expired token, or a proxy removed the header | Test with Inspector, check the expiry |
| `No module named 'mcp.server.fastmcp'` | Old v1 example | Use `MCPServer` from `mcp.server` |
| "Error executing tool" with no reason | The tool raised an exception | Read the server log. Return refusals, don't raise them |
| Tool has no output schema | It returns plain `dict` | Return a Pydantic model |
| Error about the task group or session manager | The lifespan is missing | Run `mcp.session_manager.run()` in the FastAPI lifespan |
| Chat says "Genie had a problem" | The real reason is in the server log. Usually a wrong `LLM_` value or a provider limit |
| `/api` routes return 404 | The MCP app was mounted first | Mount it at `/` last |
| Client opens a login page | It got a 401 and is trying OAuth | The token header is missing or wrong |

## 3. Order problems
| Symptom | Likely cause |
|---|---|
| `CONFIRMATION_INVALID` | Older than 10 minutes, wrong user, or the AI invented the id |
| `deadlock detected` | A function locked something before the cart. Always lock the cart first |
| Preview refused although the new dish is safe | Another dish in the cart breaks an allergy said earlier. See `conflicts` |
| Dish count doubled | `add` was repeated after a timeout. Use `mode="set"` |
| `CART_CHANGED` every time | The hash uses unsorted items, or includes a changing value such as the time |
| Search returns nothing | That cuisine doesn't exist in the city. Check [Database.md](Database.md) section 5 |
| Late-night restaurant shown as not serving at 01:00 | Hours pass midnight. Use `opens_now` and India time, not the server's UTC time |
| Wrong price in the cart | The dish was found by name. Use `dish_id` |
| ETA looks wrong | `lat` and `lng` are swapped |
| Large order never completes | The second call needs the **same id** and `second_confirmation=true` |

## 4. Agent problems
| Symptom | Fix |
|---|---|
| Asks too many questions | Add an "act" example to the prompt, then run evals again |
| Never asks | Check that the empty cart is included in the prompt |
| Suggests sweets for dinner | Skip the Desserts cuisine for meal requests |
| Adds an alternative without asking | Check the prompt rule and the intent group in [Intents.md](Intents.md) section 3 |
| Invents dishes | Check that the tool result reached the LLM. Lower the temperature |
| Repeats the same tool | Make the tool's `message` say what to do next |
| "Yes" does not order | The browser must send `last_seen_message_id` from the last `done` event |
| Provider rejects the request after a long chat | History trimming separated a tool call from its result |
| 429 from the LLM | Wait and retry once, then tell the user. Never retry `place_order` blindly |

## 5. Hosting problems
| Symptom | Fix |
|---|---|
| First request is slow | The server or database is sleeping |
| Replies arrive all at once | A proxy is buffering. Send `Cache-Control: no-cache` and `X-Accel-Buffering: no` |
| Database connection closed | Check pooled connections before use |

## 6. Logs
Log one line per tool call: time, request id, user id, tool, `code`, duration. **Never log tokens, passwords or full chat messages.**

## 7. Record every real bug
Add it to `FAILURES.md`. You will need one for the walkthrough.

```
Date:
What failed:
Why:
What I changed:
Test added:
Result before → after:
```
