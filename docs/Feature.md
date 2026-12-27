# Features

**Author:** Gaurav Singh. Priority: **P0** must work, **P1** good to have, **P2** bonus.

## 1. Backend
| # | Feature | Priority | Example |
|---|---|---|---|
| 1 | Account and food profile | P0 | Jain, no peanut, ₹500 budget |
| 2 | Judges' test token | P0 | One call creates a ready user |
| 3 | Smart search | P0 | Spicy, under ₹300, within 30 minutes |
| 4 | Safe menu | P0 | Shows safe dishes and says how many were hidden, and why |
| 5 | Allergen and diet lock | P0 | Peanut dish is refused in every route |
| 6 | Closed-restaurant lock | P0 | R013 cannot take an order |
| 7 | One-restaurant cart | P0 | Asks before replacing the cart |
| 8 | Order preview | P0 | Items, total, ETA, confirmation id |
| 9 | Single-use confirmation | P0 | An old, fake or used id fails |
| 10 | Second confirmation | P0 | Above ₹2,000 or above the profile budget |
| 11 | Hard limit for one order | P0 | "Under ₹300" refuses a ₹320 cart, even if the AI forgets the limit |
| 11a | One-step swap | P0 | If the new dish is refused, the old one stays |
| 12 | Track and cancel | P0 | Cancel until preparation starts |
| 13 | Clean data | P0 | Hidden instructions are reported and never stored |
| 13a | Serving-now ranking | P0 | A restaurant that opens at 18:00 is ranked lower at lunch |
| 13b | Honest "not available" | P0 | No biryani in Pune, so real options are offered |

## 2. Genie
| # | Feature | Priority | Example |
|---|---|---|---|
| 13c | Show without adding | P0 | "Show me spicy food" leaves the cart alone |
| 14 | Natural ordering | P0 | "Jain food, gluten free" |
| 15 | Multi-turn edits | P0 | "Make it two" |
| 16 | One clear question | P0 | "Something nice" → "Spicy, light or sweet?" |
| 16a | "Did you mean" | P0 | "Spice House 7" → offers the closest real names |
| 17 | Waits for yes | P0 | Enforced by code |
| 18 | Live cart | P0 | Updates after each tool call |
| 19 | Streaming and tool trace | P1 | "Searched Bengaluru, 5 matches" |
| 20 | Live tracking | P1 | Status appears in the chat |
| 21 | Your usual | P1 | Based on past orders |
| 22 | Why this dish | P1 | "Veg, no peanut, ₹272, 25 min" |

## 3. Bonus
| # | Feature | Priority | Example |
|---|---|---|---|
| 23 | Hinglish | P2 | "Bhai kuch teekha veg mangwa do, 300 ke andar". "Mat order karo" never orders |
| 24 | Time-of-day suggestions | P2 | Idli in the morning, biryani at night |
| 25 | Voice | P2 | Speak the order, edit the text, hear the reply |
| 26 | Group orders | Only if time is left | Friends add items by link, only the host orders |

## 4. What makes this project different
1. **Safety in one function.** `block_reason` protects every route.
2. **Honest refusals.** Every "no" gives a reason and an alternative.
3. **Allergies said in chat are locked too.** They are saved on the cart, not only remembered by the AI.
4. **Attack tests are part of the project,** not only the 40 sample intents.
5. **Before and after eval results,** including failures.
