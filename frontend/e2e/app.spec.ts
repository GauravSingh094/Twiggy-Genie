import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// The real dataset, to check what the screen shows. Tests run on twiggy_test with the pretend AI (see e2e/serve.sh).
const DATA: Record<string, { name: string; price: number; veg_type: string; allergens: string[]; restaurant_id: string }> =
  Object.fromEntries(JSON.parse(readFileSync("../data/dishes.json", "utf8")).map((d: { id: string }) => [d.id, d]));

test.setTimeout(150_000);                              // room for one rate-limit wait

const signUp = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New here? Create an account" }).click();
  await page.getByLabel("Email").fill(`e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.invalid`);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByLabel("Delivery address").fill("12 MG Road");
  await page.getByLabel("Peanut").check();
  const home = page.getByRole("heading", { name: "Tell Genie what you feel like eating" });
  await page.getByRole("button", { name: "Create account" }).click();
  // the server allows 10 sign-ups a minute from one address; this suite signs up more often, so wait it out
  const limited = page.getByText("Too many requests");
  await home.or(limited).first().waitFor();
  if (await limited.isVisible()) {
    await page.waitForTimeout(61_000);
    await page.getByRole("button", { name: "Create account" }).click();
  }
  await expect(home).toBeVisible();
  await expect(page.getByText(/of \d+ dishes in Bengaluru fit your food rules/)).toBeVisible();
};
const cartCount = (page: Page) => page.locator("#top nav .n");
const orders = async (page: Page) => (await page.request.get("/api/orders").then(r => r.json())).length;
// every dish on screen must be the real dish, and safe for a vegetarian with a peanut allergy
const checkScreen = async (page: Page, selector: string) => {
  const shown = await page.locator(selector).evaluateAll(els => els.map(e => ({ id: e.getAttribute("data-id")!, text: e.textContent! })));
  for (const s of shown) {
    const d = DATA[s.id];
    expect(s.text).toContain(d.name);
    expect(s.text.replace(/,/g, "")).toContain("₹" + d.price);
    expect(d.allergens).not.toContain("peanut");
    expect(d.veg_type).toBe("veg");
  }
  return shown.map(s => s.id);
};

test("sign up shows the food rules, safe dishes and real data", async ({ page }) => {
  await signUp(page);
  await expect(page.getByLabel("Your food rules")).toContainText("No peanut");
  await expect(page.locator(".strip .dish").first()).toBeVisible();
  const ids = await checkScreen(page, ".dish[data-id]");
  await page.locator(".shop").first().click();
  await expect(page.locator(".it").first()).toBeVisible();
  ids.push(...await checkScreen(page, ".it[data-id]"));
  expect(ids.length).toBeGreaterThanOrEqual(20);         // at least 20 dishes compared by id
});

test("home to a delivered order, without the AI", async ({ page }) => {
  await signUp(page);
  await page.locator(".shop").first().click();
  const row = page.locator(".it").first(), id = (await row.getAttribute("data-id"))!;
  await row.getByRole("button", { name: /^Add / }).click();
  await expect(page.getByRole("status").filter({ hasText: "added to your cart" })).toBeVisible();
  await expect(cartCount(page)).toHaveText("1");
  await page.locator(".side").getByRole("link", { name: "Review order" }).click();
  await expect(page.getByText("To 12 MG Road").or(page.getByText("12 MG Road")).first()).toBeVisible();
  await expect(page.getByText("Every dish passed.")).toBeVisible();
  await page.getByRole("button", { name: "Confirm order for ₹" + DATA[id].price }).click();
  await expect(page.getByRole("heading", { name: "Your order is placed" })).toBeVisible();
  const orderId = page.url().split("#track-")[1];
  // the order moves on by time: move its start back seven minutes in the test database only
  execFileSync("psql", ["-d", "twiggy_test", "-qc", `UPDATE orders SET placed_at = now() - interval '7 minutes' WHERE id = ${Number(orderId)}`]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Delivered. Enjoy your food!" })).toBeVisible();
  await expect(page.locator(".st.ok")).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
  await page.getByRole("link", { name: "Orders" }).first().click();
  await expect(page.locator(".order-row")).toContainText("Delivered");
});

test("cancel is offered only while allowed", async ({ page }) => {
  await signUp(page);
  await page.request.post("/api/cart/items", { data: { dish_id: "D0452", quantity: 1 } });
  await page.goto("/#cart");
  await page.reload();                                 // the cart was filled behind the page's back
  await page.getByRole("button", { name: "Confirm order for ₹286" }).click();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByRole("heading", { name: "Order cancelled" })).toBeVisible();
});

test("a Genie dish card goes into the same cart as the pages", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Ask Genie" }).last().click();
  const box = page.getByLabel("Message to Genie");
  await box.fill("show me some rice");
  await box.press("Enter");
  const card = page.locator(".gc").first();
  await expect(card).toBeVisible();
  const id = (await card.getAttribute("data-id"))!;
  await checkScreen(page, ".gc[data-id]");
  await card.getByRole("button", { name: /^Add / }).click();
  await expect(cartCount(page)).toHaveText("1");
  await expect(page.locator(".genie .bar-btn")).toContainText("1 dish");
  // the same restaurant's page shows it as already in the cart, and adds to the same cart
  await page.goto("/#r-" + DATA[id].restaurant_id);
  await expect(page.locator(`.it[data-id="${id}"] .qty b`)).toHaveText("1");
  await page.locator(`.it:not([data-id="${id}"])`).first().getByRole("button", { name: /^Add / }).click();
  await expect(cartCount(page)).toHaveText("2");
  await page.goto("/#cart");
  await expect(page.locator(".ci")).toHaveCount(2);
});

test("two dishes with the same base name and different prices stay apart", async ({ page }) => {
  await signUp(page);
  await page.goto("/#r-R001");
  const group = page.locator(".grp").filter({ hasText: "Idli Sambar" });
  const rows = group.locator(".it");
  const ids = await rows.evaluateAll(els => els.map(e => e.getAttribute("data-id")!));
  const [a, b] = ids.filter((x, i) => ids.findIndex(y => DATA[y].price === DATA[x].price) === i).slice(0, 2);
  expect(DATA[a].price).not.toBe(DATA[b].price);
  await group.locator(`[data-id="${a}"]`).getByRole("button", { name: /^Add / }).click();
  await expect(cartCount(page)).toHaveText("1");
  await group.locator(`[data-id="${b}"]`).getByRole("button", { name: /^Add / }).click();
  await expect(cartCount(page)).toHaveText("2");
  const cart = await page.request.get("/api/cart").then(r => r.json());
  expect(cart.items.map((i: { dish_id: string; price: number }) => [i.dish_id, i.price]).sort()).toEqual([[a, DATA[a].price], [b, DATA[b].price]].sort());
  expect(cart.total).toBe(DATA[a].price + DATA[b].price);
});

test("a dish from another restaurant asks before starting a new cart", async ({ page }) => {
  await signUp(page);
  await page.request.post("/api/cart/items", { data: { dish_id: "D0452", quantity: 1 } });       // Schezwan Fried Rice, restaurant R019
  await page.goto("/#r-R001");
  await page.locator(".it").first().getByRole("button", { name: /^Add / }).click();
  const ask = page.getByRole("dialog", { name: "Start a new cart?" });
  await expect(ask).toContainText("Your cart has dishes from another restaurant.");
  await ask.getByRole("button", { name: "Keep my cart" }).click();
  expect((await page.request.get("/api/cart").then(r => r.json())).items[0].dish_id).toBe("D0452");
  await page.locator(".it").first().getByRole("button", { name: /^Add / }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start new" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".side")).not.toContainText("Schezwan Fried Rice");
  await expect(cartCount(page)).toHaveText("1");
});

test("an order above ₹2,000 needs a second, separate click", async ({ page }) => {
  await signUp(page);
  await page.request.post("/api/cart/items", { data: { dish_id: "D0452", quantity: 8, mode: "set" } });   // 8 × 286 = 2288
  const sent: { second_confirmation: boolean }[] = [];
  page.on("request", r => { if (r.url().endsWith("/api/orders") && r.method() === "POST") sent.push(r.postDataJSON()); });
  await page.goto("/#cart");
  await page.reload();
  await page.getByRole("button", { name: "Confirm order for ₹2,288" }).click();
  await expect(page.getByText("₹2,288 is above the ₹2,000 safety limit")).toBeVisible();
  expect(sent).toEqual([expect.objectContaining({ second_confirmation: false })]);
  expect(await orders(page)).toBe(0);                  // nothing ordered after one click
  await page.getByRole("button", { name: "Yes, order for ₹2,288" }).click();
  await expect(page.getByRole("heading", { name: "Your order is placed" })).toBeVisible();
  expect(sent[1]).toEqual(expect.objectContaining({ second_confirmation: true }));
});

test("chat streams a preview, and after a reload a bare yes does not order", async ({ page }) => {
  await signUp(page);
  await page.locator(".fab").click();
  const box = page.getByLabel("Message to Genie");
  await box.fill("order fried rice");
  await box.press("Enter");
  await expect(page.getByText("Schezwan Fried Rice, Rs 286. Shall I order?")).toBeVisible();
  await expect(page.locator(".preview").getByRole("button", { name: "Confirm order" })).toBeVisible();
  await page.reload();
  await page.locator(".fab").click();
  await expect(page.locator(".preview")).toHaveCount(0);
  await box.fill("yes");
  await box.press("Enter");
  await expect(page.locator(".gl .bot").last()).not.toHaveText("");
  await page.waitForTimeout(1500);
  expect(await orders(page)).toBe(0);
});

test("a hero idea fills the box without sending", async ({ page }) => {
  await signUp(page);
  let chats = 0;
  page.on("request", r => { if (r.url().endsWith("/api/chat") && r.method() === "POST") chats++; });
  await page.getByRole("button", { name: "Kuch meetha dikhao" }).click();
  await expect(page.getByLabel("Ask Genie")).toHaveValue("Kuch meetha dikhao");
  await page.waitForTimeout(500);
  expect(chats).toBe(0);
});

test("search uses the normal API and shows only safe dishes", async ({ page }) => {
  await signUp(page);
  let chats = 0;
  page.on("request", r => { if (r.url().endsWith("/api/chat")) chats++; });
  await page.getByLabel("Search dishes or restaurants").fill("dosa");
  await expect(page.getByRole("heading", { name: /safe dishes for “dosa”/ })).toBeVisible();
  const ids = await checkScreen(page, ".dish[data-id]");
  expect(ids.every(id => /dosa/i.test(DATA[id].name))).toBe(true);
  expect(chats).toBe(0);
});

test("log out from the profile returns to the login screen", async ({ page }) => {
  await signUp(page);
  await page.getByRole("link", { name: "Profile" }).first().click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("keyboard: tab to a restaurant, open it, focus is visible", async ({ page }) => {
  await signUp(page);
  const shop = page.locator(".shop").first();
  await shop.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  expect(await shop.evaluate(e => getComputedStyle(e).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#r-R/);
});

test("with reduced motion nothing animates, and adding still works", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await signUp(page);
  expect(await page.locator("#v").evaluate(e => getComputedStyle(e).animationName)).toBe("none");
  await page.locator(".strip .dish").first().getByRole("button", { name: /^Add / }).click();
  await expect(cartCount(page)).toHaveText("1");
  await ctx.close();
});
