# Final checklist: both plans merged

**Author:** Gaurav Singh. This combines our plan with the ChatGPT plan and its review of ours.

✅ done and tested · 🔍 built, check with a real AI · ⏳ to do

## 1. Where our plan was wrong or weak
| # | Point | Correct? | What changed | State |
|---|---|---|---|---|
| 1 | Swap was two steps and could leave both dishes | Yes | `replace_dish_id` swaps in one step | ✅ |
| 2 | A price limit could be forgotten by the AI | Yes | Saved on the cart, checked at edit, preview and order | ✅ |
| 3 | A new allergy that conflicts with the cart might not block checkout | Yes | Allergy is always saved, checkout is blocked | ✅ |
| 4 | Two previews for one cart could be a problem | Yes. An old one could order a refilled cart | Only the newest preview works | ✅ |
| 5 | No fixed lock order | Yes | The cart is always locked first | ✅ |
| 6 | Creation time doesn't prove that the user saw the preview | Yes | Browser confirms the last message shown | ✅ |
| 7 | "Show me" and "order" were treated the same | Yes | Show first, add only when asked | 🔍 |
| 8 | "Spice House 7" → "Dosa Junction 7" is only a number match | Yes. Three other Bengaluru names are closer | Offer the closest names, never choose | ✅ |
| 9 | "Pass the ₹400 budget" was unclear | Yes | Now says "go over" | ✅ |
| 10 | Biryani for two at ₹572, when cheaper pairs fit ₹500 | Yes | Examples are now ₹368, ₹456 and ₹368 | ✅ |
| 11 | "41 of 49" names had no stated method | Yes | The five words used are now listed | ✅ |
| 12 | "Large cheaper than Regular" depends on how you count | Yes | Both counts are shown | ✅ |
| 13 | Seed was needed in Phase 0 but built in Phase 1 | Yes | Moved to Phase 0 | ✅ |
| 14 | Eval rule punished a suggestion with an empty cart | Yes | A suitable suggestion can pass | ✅ |
| 15 | Prototype claims had no runnable proof | Fair | 47 tests are included | ✅ |
| 16 | No standalone dataset checker | Fair | `check_intents.py` | ✅ |
| 17 | MCP tokens could not be cancelled | Yes | Cancel button and endpoint | ✅ |

## 2. Good ideas taken from ChatGPT's plan
| Idea | State |
|---|---|
| Automatic tests on GitHub | File written, not run on GitHub yet |
| "Under 300" means ₹299 | 🔍 |
| "nahi, abhi mat order karo" must not order | ✅ |
| Restaurant closes between preview and order | ✅ |
| Compare clean and poisoned descriptions | ⏳ |
| Raw eval results, and a "not exercised" result | ✅ |
| Order timeline, and a question when several orders are active | ✅ |
| Exact time slots, editable voice text, mute | 🔍 |
| "No listed allergens" wording | 🔍 |
| Browser tests, screen sizes, keyboard focus | ⏳ |
| Deploy a small MCP server early | ⏳ |
| Rollback rule, demo order | ⏳ |
| Group order design | ⏳ Only if time is left |

## 3. Not taken, and why
| Idea | Reason |
|---|---|
| Separate worker for order status | ChatGPT's review also chose our time-based version |
| LangGraph, SQLAlchemy, Alembic | More to learn and explain. A short loop and plain SQL are enough here |
| Separate website hosting | One app is easier to deploy and keep awake |
| Always block above the profile budget | Intent 5 has a ₹400 budget but expects a second question above ₹2,000. We ask again. A limit said in the request **does** block |
| Reject unknown allergies in the test token | A judge's test could fail. We accept it, block by name and warn |
| Test token valid for 2 hours | It may expire during judging. Ours lasts 7 days |
| Extra edit tools | The brief names 8 tools. `add_to_cart` covers edits |
| Version numbers on carts | The cart lock and cart hash already catch changes |

## 4. Mandatory requirements
| ID | Requirement | State |
|---|---|---|
| M1 | Sign up, log in, profile | ✅ |
| M2 | Search, menu, cart, orders, status | ✅ |
| M3 | MCP server, 8 tools | ✅ Local. ⏳ On the live address |
| M4 | Genie agent | ✅ Code. 🔍 Quality with a real AI |
| M5 | Guardrails in code | ✅ |
| M6 | Evals | ✅ Script. ⏳ Real run and results |
| G1, G2, G3 | Trace, usual order, live tracking | ✅ |
| Bonus | Hinglish, time of day, voice | 🔍 |
| — | `POST /api/eval/token` | ✅ |
| — | Public repo, live link, README results, demo video | ⏳ |

## 5. Questions for the organisers
1. Is AI help allowed in this round?
2. Should an order above the profile budget be blocked, or confirmed again?
3. Does one working bonus earn all 30 points?

## 6. Before you submit
- [ ] All 8 tools work from MCP Inspector on another network
- [ ] One full order, one blocked allergy, one closed restaurant and one large order shown on the live link
- [ ] All 40 intents run, first and final results published
- [ ] No `TODO` in the README, no secrets in the repo history
- [ ] `/health` works after a night without use
- [ ] LLM quota is enough for judging
- [ ] At least one bonus works live
- [ ] One real failure is written up
- [ ] You can explain `commerce.py` line by line
