# Design: Genie web app

**Author:** Gaurav Singh. Built after the backend passes its tests.

## 1. Principles
1. **Safety is visible.** The user always sees which diet and allergens are being applied.
2. **The cart is never a surprise.** It updates the moment a tool changes it.
3. **One clear action.** When an order is ready, the only main button is "Confirm order".
4. **Plain words.** Show "Searching restaurants", not `search_restaurants()`.

## 2. Screens
| Screen | Contents |
|---|---|
| Sign up / log in | Email and password |
| Profile | City, address, diet, allergens, default budget, "Create MCP token" |
| Chat (home) | Conversation, tool trace, input box, mic button, live cart |
| Orders | Past orders with status and "Order again" |

## 3. Chat layout
```
┌──────────────────────────────────────────────────────────┐
│ Genie         Veg · No peanut · ₹500 budget      Profile │
├───────────────────────────────────┬──────────────────────┤
│ You: something spicy under 300    │ YOUR CART            │
│                                   │ Dosa Co 25 · 25 min  │
│  ✓ Searched Bengaluru, 5 matches  │                      │
│  ✓ Added Kadai Paneer             │ Kadai Paneer   − 1 + │
│                                   │ ₹272                 │
│ Genie: Kadai Paneer, ₹272.        │                      │
│ Veg, no peanut, 25 min.           │ Total          ₹272  │
│ Shall I order it?                 │                      │
│                                   │ [ Confirm order ]    │
├───────────────────────────────────┴──────────────────────┤
│ Type or speak…                                  🎤  Send │
└──────────────────────────────────────────────────────────┘
```
On phones the cart becomes a bar at the bottom ("1 item · ₹272") that opens as a sheet.

## 4. Components
| Component | Behaviour |
|---|---|
| Safety chips | Always visible at the top. Tapping one opens Profile |
| Tool trace | One line per tool call. Tap to see input and result |
| Dish card | Name, price, ETA, spice level and "Why this dish" |
| Confirm button | Belongs to one preview. It disappears when the cart changes or a newer preview appears. Sends "yes" to the chat, so the button and typing follow the same path |
| Second confirmation | A separate card with the total in large text and the reason ("above ₹2,000" or "above your ₹500 budget") |
| Order tracker | Five steps that fill in live, plus "Cancel" while it is still allowed |

**"Why this dish" is built from real fields** (diet, allergens, price, ETA). The AI does not write it, so it always matches the data. An empty allergen list is shown as "no listed allergens", never "allergen-free".

## 5. States to design
| State | What the user sees |
|---|---|
| Empty chat | Three example requests that work in the user's city |
| Thinking | Live tool trace, not a blank spinner |
| No results | "No biryani in Pune right now. You can try North Indian or Street Food" |
| Wrong restaurant name | "I can't find Spice House 7 in Bengaluru. Which one did you mean?" with the closest real names as buttons |
| Restaurant opens later | "Serves from 18:00" label on the dish card |
| Unknown allergy | "Twiggy's data doesn't cover sesame. Please check with the restaurant" |
| Blocked dish | "I can't add Prawn Curry. It contains shellfish, which is on your allergy list" |
| Expired confirmation | "That preview has expired. Here is a new one" |
| Order result unknown | "Checking your order…" The app asks the server before offering Retry |
| Connection lost | "Connection lost. Your cart is saved" and a Retry button |

## 6. Visual style
| Token | Value | Use |
|---|---|---|
| Background | `#FFFBF5` | Page |
| Surface | `#FFFFFF` | Cards |
| Text | `#1F1A17` | Main text |
| Muted text | `#6B5F57` | Trace and labels |
| Primary | `#B93815` | Main button |
| Safe | `#1B7F4B` | Veg and safe labels |
| Warning | `#9A5B00` | Second confirmation |

Font: Inter, with the system font as fallback. Base size 16 px. Spacing in steps of 8 px. Corners 12 px.

## 7. Accessibility
- Veg and non-veg are shown with a word as well as a colour.
- Text contrast is at least 4.5:1. Touch targets are at least 44 px.
- Everything works with a keyboard, with a visible focus ring.
- New replies and status changes use `aria-live="polite"`.
- The layout is checked at 360, 768 and 1,440 px wide.
- When the cart sheet closes, focus returns to the button that opened it.
- Voice is always optional. Typing does everything.
