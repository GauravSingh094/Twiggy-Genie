# Genie Agent

**Author:** Gaurav Singh

## 1. How it works
Genie is a short loop, not a framework. It connects to our own `/mcp` with the user's token, so it has exactly the same powers as Claude or Cursor.

```
if a preview is waiting, the user has seen it, and the message is a clear yes:
    code calls place_order. No AI is involved
else:
    repeat up to 8 times:
        ask the AI (stream the text). If the provider fails, ask the next one (see below)
        if it wants no tool: stop
        call each tool through /mcp, stream the trace
save the messages
```
The code is in [app/agent.py](../app/agent.py).
If it reaches 8 steps, Genie says what it has done so far and asks how to continue. When trimming history, never separate a tool call from its result, or the LLM provider will reject the request.

**Four providers.** Gemini, Groq, OpenRouter and Cohere are tried in that order ([Setup.md](Setup.md) section 3). Only the failed LLM call moves to the next provider, never a tool call, because tools run only after a reply has fully arrived. The turn then stays on the new provider. The `done` event lists the models used.

**Price limits in code.** `price_limit` reads the user's own message: "under", "below", "less than", "se kam", "ke andar" + amount means amount − 1, and "up to", "max", "within" + amount means the amount itself. Times and counts ("under 30 minutes") are ignored. The limit is forced into `max_total` of `add_to_cart` and `preview_order`, even if the AI sends a higher number or none.

**Fewer tokens.** Before a tool result goes to the AI, empty fields are dropped (allergens always stay), JSON is compact, and a search shows at most 3 restaurants with 2 dishes each. Older turns keep only the user's and Genie's text; only the latest turn keeps its tool results. Measured: about 2,300 to 3,300 tokens per call. The full result still goes to the browser.

## 2. Ask or act
**Rule: ask only if a missing detail would change what gets ordered.**

| Situation | Decision | Example |
|---|---|---|
| Refers to something that isn't there | Ask | "make it two" with an empty cart |
| No dish, cuisine, taste, price or occasion | Ask | "something nice" |
| "Show me…", "what do you have" | **Show only.** The cart does not change | "show me spicy food" |
| "Order", "get me", "add" | Search, add, preview | "order something spicy" |
| A food request without a verb | Suggest the best match and 2 others, ask to add | "a dessert under 150" |
| Requested dish is unsafe | Refuse and offer a safe option | "prawn curry" with a shellfish allergy |
| Requested item doesn't exist | Say so, offer real options | "Chicken biryani" in Delhi |
| Restaurant name is slightly wrong | Ask "Did you mean…?" | "Spice House 7" |
| Preview shown, order not confirmed | Always wait | Every order |

Every sample intent and about 30 more conversation scenarios are worked out in [Intents.md](Intents.md).

Ask **one** question, with 2 or 3 choices. Never ask about diet, allergens or city, because the profile has them.

## 3. The confirmation gate (code, not prompt)
The AI is never given the `place_order` tool. Code calls it only if **all** are true:
1. The user has **seen this exact preview**. The browser sends the id of the last message it finished showing, and it must be the one with this confirmation. A creation time alone does not prove that, because the connection may have dropped.
2. The latest message is a clear yes, such as "yes", "confirm", "haan" or "kar do".
3. For a second confirmation, the same check applies to the message that asked again. So one "yes" can never cover both questions.

A message with a "no" in it is never a yes: "nahi, abhi mat order karo" must not order. Clearing the chat cancels any waiting confirmation.

"Yes, but make it two" is not a clear yes. It is an edit and leads to a new preview.

## 4. System prompt
See `PROMPT` in [app/agent.py](../app/agent.py). It contains the rules above, the time in India, the profile, the cart and the usual order.

The prompt improves behaviour. It is **not** a safety layer. The backend is.

## 5. Common edits
| User says | Tool calls |
|---|---|
| "make it two" | `add_to_cart(dish_id, quantity=2, mode="set")` |
| "remove the dosa" | `add_to_cart(dish_id, quantity=0, mode="set")` |
| "swap the paneer for something less spicy" | Search with a `max_spice` below the paneer's level, then `add_to_cart(new_dish, replace_dish_id=paneer)` |
| "actually no dairy" | `preview_order(avoid_allergens=["dairy"])`. The server saves the allergy and blocks checkout until the dairy dishes are replaced |

After any edit, the old confirmation id stops working, so a new preview is required.

## 6. Extra features
- **Your usual (G2):** the most-ordered dish from past **delivered** orders, using SQL. Prices are today's, not the old ones. It still passes all safety rules.
- **Time of day (bonus):** the prompt includes local time, and Genie uses it only when the request is open. Slots: breakfast 06–11, lunch 11–16, snacks 16–19, dinner 19–23. It only changes the order of safe results.
- **Hinglish (bonus):** handled by the LLM, but tested with real sentences in [Testing.md](Testing.md).
- **Voice (bonus):** the browser's speech features turn speech into text and read replies aloud. The user can edit the text before sending, and mute replies. The same chat and the same gate apply.
