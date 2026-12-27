# Database

**Author:** Gaurav Singh. Postgres 16. This schema and seed script were run on Postgres 16 with the real dataset.

## 1. Tables
```mermaid
erDiagram
  users ||--o{ api_tokens : has
  users ||--o| carts : has
  carts ||--o{ cart_items : contains
  users ||--o{ confirmations : gets
  confirmations ||--o| orders : becomes
  users ||--o{ orders : places
  orders ||--o{ order_items : contains
  restaurants ||--o{ dishes : serves
  users ||--o{ messages : chats
```

## 2. `schema.sql`
The full file is [schema.sql](../schema.sql).

## 3. Why it is built this way
| Choice | Reason |
|---|---|
| `restaurants` has no description | Hidden instructions cannot enter the system |
| `orders.confirmation_id` is `UNIQUE` | The database itself refuses a double order |
| `order_items` copies name and price | Old orders stay correct if the menu changes |
| Only a hash of each token is stored | A leaked database does not leak logins |
| `carts` uses `user_id` as its key | One cart per user, so carts cannot mix |
| Cart keeps extra allergens, diet and `max_total` | "No peanuts" said in chat stays active even if the AI forgets it. Cleared when the order is placed, the cart is emptied, or an empty cart is unused for 2 hours |
| Status is not stored | It is calculated from `placed_at` and `cancelled_at` |

## 4. `app/seed.py`
It is safe to run more than once. It keeps every id and never stores `description`. It also **reports** every description that is not the normal sentence, so a new attack is noticed even if its wording is new. The original dataset files are never edited.

The full file is [app/seed.py](../app/seed.py). A correct run prints `Seeded [120, 3000]` and exactly 8 suspicious ids.

## 5. Dataset facts
- 120 restaurants, 20 per city. 111 open, 9 closed.
- 3,000 dishes, 25 per restaurant. Prices ₹92 to ₹706.
- `spice_level` runs from **0** to 5, although the dataset README says 1 to 5.
- Every dish in a Chinese restaurant contains soy.
- Text fields contain no hidden characters, links or encoded text, and JSON and CSV match in every field.
- In 739 cases a restaurant lists the same dish name more than once, and in 510 of them the prices differ. **Always use `dish_id`, never the name.**
- "Large" often costs less than "Regular": in 85 of 225 dish groups comparing the first of each, or 135 of 378 comparing every pair. Never assume a price from the size.

| City | Missing cuisines |
|---|---|
| Bengaluru | Seafood, Healthy, Biryani |
| Mumbai | North Indian, Desserts |
| Delhi | South Indian, Biryani |
| Hyderabad | Street Food, North Indian, Chinese, Desserts |
| Pune | Seafood, Healthy, Biryani |
| Chennai | Street Food, Desserts |

### City centres used for ETA
| City | lat | lng |
|---|---|---|
| Bengaluru | 12.9680 | 77.5871 |
| Mumbai | 19.0590 | 72.8782 |
| Delhi | 28.6225 | 77.2146 |
| Hyderabad | 17.3892 | 78.4804 |
| Chennai | 13.0689 | 80.2747 |
| Pune | 18.5116 | 73.8745 |

All data problems and their status: [Traps.md](Traps.md).

## 6. The most important transaction: `place_order`
In one transaction (see [app/commerce.py](../app/commerce.py)):
1. Lock the **cart** first. Every cart and order function does this, so two calls can never deadlock.
2. Lock the confirmation, filtered by id **and user**. Already used: return `ALREADY_PLACED` with the old order id. Missing or expired: stop.
3. Check diet, allergens, city, open status and `max_total` again.
4. Recalculate the cart hash. Different means `CART_CHANGED`.
5. If a second confirmation is needed and has not been asked for, save `second_asked_at` and return.
6. Insert the order and its items, mark the confirmation used, empty the cart.

`preview_order` cancels older unused confirmations. Without this, an old preview could order a cart that was emptied and filled again.

**Cart hash:** SHA-256 of the sorted items (dish, quantity, price), the address, all active diets and allergens, and `max_total`.
