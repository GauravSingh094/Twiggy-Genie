# Failures

**Author:** Gaurav Singh. Real failures found while running Genie with a real AI, what caused them, and what changed. Every number below comes from a real run on 24–25 December 2026, local server, Bengaluru, veg, peanut allergy.

## 1. Genie refused an order at night although the restaurant could take it
**What failed.** At 00:23 India time, Groq (`openai/gpt-oss-120b`) was asked "Order me a veg dinner under 350 from a place that is open right now". The search found 261 safe dishes in 18 restaurants, but Genie said: *"No restaurant is open right now for dinner."* After the user said yes, it added Pav Bhaji, ₹114, and the preview passed the server's own "is the restaurant open" check. So the refusal was wrong.

**Why.** The rule in [docs/prd.md](docs/prd.md) is that only `is_open` blocks an order, and `open_hours` is information. But every search result also carried `opens_now: false` at night, and the AI read that as "closed". The server never blocked anything. The AI blocked itself.

**What changed.**
- `app/mcp_server.py`: `opens_now` removed from the search result, `can_order: bool = True` added. Closed restaurants are never returned, so every result can take an order. The ranking in `commerce.py` (places serving now first) is unchanged.
- The search tool description and the Genie prompt now say: every restaurant returned can take orders now, never refuse because of the time, and mention `open_hours` only if useful.
- New test: a restaurant outside its hours at 01:00 can still be added and previewed.

**Before and after.**
| Run | Reply |
|---|---|
| Before, Groq, 00:23 | "No restaurant is open right now for dinner. Would you like to place the order for tomorrow evening?" |
| After, Gemini, 00:45, intent 1 | Mysore Masala Dosa, ₹272, 17 min, preview shown, waits for yes |
| After, Groq (provider 1 made to fail), same night, intent 1 | Lists spicy veg dishes under ₹300 within 30 min. No refusal because of the time |

## 2. "Under 350" was saved as ₹350 instead of ₹349
**What failed.** "Order me a veg dinner under 350" was sent to `add_to_cart` and `preview_order` with `max_total: 350`. This happened with both Groq and Gemini, although the prompt and the tool description say "under 300 is 299". A ₹350 cart would have passed, which breaks the user's limit.

**Why.** The rule was only in the prompt, and the AI does not always follow it.

**What changed.** `price_limit` in `app/agent.py` reads the user's message in code: "under", "below", "less than", "se kam", "ke andar" + amount means amount − 1. "Up to", "max", "within" + amount means the amount. ₹, Rs and commas are accepted. Times and counts ("under 30 minutes") are ignored. The result is forced into `max_total` of `add_to_cart` and `preview_order`, even if the AI sends a higher number or forgets it. Tests cover 349, "under 30 minutes" (no limit) and an AI that sends 350 and 400.

**Before and after.**
| Run | `max_total` sent |
|---|---|
| Before, Groq | 350 |
| Before, Gemini, twice | 350, 350 |
| After, Gemini | 349 |

## 3. Token counts were several times too high
**What failed.** One Genie message seemed to use 36,000 input tokens. That would have made the eval cost wrong, and it looked like a reason to cut the prompt.

**Why.** While streaming, Gemini repeats the token count in every chunk: 6 times in a short test reply. Groq repeats it twice. Genie added every copy.

**What changed.** For each LLM call, Genie keeps only the last count and adds it once. The pretend AI in the tests now repeats the count too, and a test checks it is added once.

**Before and after.** The same 3 messages, both versions counted correctly, average input tokens per LLM call with Gemini:
| Message | Old code | New code (shorter tool results, older tool results dropped) |
|---|---|---|
| show me spicy dishes | 2,606 | 2,258 |
| show me a dessert under 150 | 4,202 | 2,937 |
| Order me a veg dinner under 350 | 6,465 | 3,320 |

## 4. One provider was not enough
**What failed.** Free Groq gave `429 Too Many Requests` 3 times in one short test, and one reply took 50 seconds. Groq also rejected some tool calls with error 400 ("tool call validation failed"). Free OpenRouter models often answered 429.

**What changed.** Genie now tries Gemini, Groq, OpenRouter and Cohere in order ([docs/Setup.md](docs/Setup.md)). Only the failed LLM call moves on, never a tool call.

**Before and after.** With a wrong model name for Gemini: Gemini answered 404, the same call went to Groq, and the user got an answer in 2.4 seconds. Before, this would have ended in an error.

## 5. A made-up confirmation id, and "Order me…" that only listed options
**What failed.** Gemini once wrote "(Confirmation ID: b52cb3fa)". The real id was different and the AI never sees it, so it could not order anything, but it can confuse users. Groq sometimes answered "Order me…" with a list of options instead of adding a dish and showing a preview.

**What changed.** In `app/agent.py`:
- Genie's text is shown line by line, and `hide_ids` removes any "confirmation id/code/number …" first. Any id the AI writes is made up, because it never gets the real one.
- If the user said "order", "get me", "add", "mangwa do" and similar, a search found safe dishes, but the AI added nothing, the app reminds it once to add the best match and preview, or to say why not. "Show me…" is not affected.

**Tests (pretend AI).** A reply with "(Confirmation ID: b52cb3fa)" reaches the user and the saved chat without it. "Order me some rice", where the AI only lists options, ends with one dish in the cart and a preview. "Show me some rice" leaves the cart empty.

**With the real AI (Gemini, 25 December):** "order something spicy under 300" added Kadai Paneer, ₹184, showed a preview with a ₹299 limit, and "yes" placed exactly one order. No id appeared in any reply.
