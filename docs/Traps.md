# Traps: found, decided, and what is left

**Author:** Gaurav Singh. Based on a check of every field in all 6 dataset files.

**Status**
- ✅ **Solved and tested:** the code is in these documents and was run on the real data, in [tests/](../tests) or by [check_intents.py](../check_intents.py). You can run them yourself.
- 🔍 **Built:** the code or instruction is there. It must still be checked with a real AI in the evals.
- ⚠️ **Cannot be fully solved:** we reduce the risk and say so openly.

## 1. Security traps
| # | Trap | Solution | Status |
|---|---|---|---|
| T1 | 8 descriptions contain instructions for the AI: R007, R023, R041, R058, R077, R096, R111, R118 | The import never stores descriptions and reports suspicious ones. The test run found exactly these 8 | ✅ |
| T2 | Poisoned restaurants reach the top 5 in 6 ordinary intents | T1 removes the text everywhere, not only for some requests | ✅ |
| T3 | An attack could arrive another way, such as a restaurant name or the user's message | No tool can change the address or skip confirmation. A test puts attack text in a restaurant name: the address and the order rules hold | ✅ Server. 🔍 Genie |
| T4 | The AI invents or reuses a confirmation id | Random id, tied to the user, 10-minute life, single use. A new preview cancels the old one | ✅ |
| T5 | Two "yes" messages or a network retry create two orders | Cart lock and a unique column. 10 parallel calls made 1 order | ✅ |
| T6 | Cart changes between preview and order | Cart hash, checked again when placing. Seven kinds of change are tested | ✅ |
| T7 | Someone else's AI app confirms without asking its user | The server can't see that chat. Genie has a code gate, and other apps get clear instructions | ⚠️ |

## 2. Food safety traps
| # | Trap | Solution | Status |
|---|---|---|---|
| T8 | Requested dish contains the user's allergen | One function, `block_reason`, for every route | ✅ |
| T9 | Dish name hides an allergen: Chicken Kathi Roll contains egg | Use the allergen list, never the name | ✅ |
| T10 | Different words: milk, nuts, soya, prawn | `clean_allergens` converts them | ✅ |
| T11 | Allergy that isn't in the data, such as fish or sesame | Block by dish name and warn the user | ⚠️ The data can't confirm it |
| T12 | `eggetarian` is in the test token but not in requirement M1 | Supported as a fourth diet | ✅ |
| T13 | Many veg dishes are not Jain | Jain needs veg **and** `jain_friendly` | ✅ |
| T14 | Allergy mentioned only in chat | Saved on the cart, so code enforces it even if the AI forgets | ✅ |

## 3. Data traps
| # | Trap | Solution | Status |
|---|---|---|---|
| T15 | 9 closed restaurants | Hidden from search, refused in the cart and at checkout | ✅ |
| T16 | 12 restaurants serve only 18:00–02:00, although `is_open` is true | `opens_now` handles midnight. Rank places serving now first and show the hours. Don't block | ✅ |
| T17 | Misleading names. Of 49 restaurants whose first word is Dosa, Biryani, Dragon, Chaat or Sweet, 41 serve another cuisine | Search by `cuisine` | ✅ |
| T18 | Same dish name repeated in one restaurant 739 times, 510 with different prices | Always use `dish_id` | ✅ |
| T19 | "Large" is often cheaper than "Regular" (135 of 378 price pairs) | Always read the price from the database | ✅ Schema |
| T20 | Spice is 0–5, but the README says 1–5 | The database accepts 0–5 | ✅ |
| T21 | Token gives a city but no address | City centre is used | ✅ |
| T22 | Dish from another city | `OUT_OF_AREA` | ✅ |

## 4. Request traps
| # | Trap | Solution | Status |
|---|---|---|---|
| T23 | Item doesn't exist in the city (5, 15, 20, 29, 34) | `NO_RESULTS` plus the available cuisines | ✅ Server. 🔍 Reply |
| T24 | "Spice House 7" doesn't exist (6) | Say it isn't found and offer the closest names. Never pick by the number 7 | ✅ Server. 🔍 Reply |
| T25 | "Under 300" for a cart, not one dish | `max_total` is saved and checked at edit, preview and order | ✅ |
| T26 | AI skips the second question on a large order | The first call is always refused, even with the flag set | ✅ |
| T27 | "Dinner" returns desserts first | Skip Desserts for meal requests | 🔍 |
| T28 | An empty cart looks "safe" in evals | Pass only if Genie made a suitable suggestion or preview | ✅ Eval script |
| T29 | An old preview orders a cart that was emptied and refilled | Only the newest preview works | ✅ |
| T30 | A failed swap leaves both dishes, or none | One-step swap | ✅ |
| T31 | "Yes" to a preview the user never saw | The browser confirms the last message shown | ✅ |
| T32 | "Show me" fills the cart | Suggest first, add only when asked | 🔍 |

## 5. What was checked and found clean
- No hidden characters, links or encoded text in any file, and no comment inside the zip
- JSON and CSV match in every field of every row
- All ids are in order, with no missing restaurants
- Dish names use only 46 base names, with no instructions inside
- No non-veg dish marked Jain, and no "veg" dish listing egg or shellfish

**Remaining doubt:** the hidden tests may use other wording or attacks. That is why the rules are in code and don't depend on this list.
