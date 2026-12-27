import { expect, test, type Page } from "@playwright/test";

// Screenshots of every page and load timing. Run with MEASURE=1 npx playwright test measure; skipped in the normal run.
test.skip(!process.env.MEASURE, "set MEASURE=1");
const OUT = process.env.SHOTS ?? "test-results/shots";

// html hides sideways overflow, so check that every main box really ends inside the screen
const fits = (page: Page) => page.evaluate(() => [...document.querySelectorAll("#top, #rules, #v, .hero, .shops, .menu, .two, .genie, .tabs, .cart-bar, .log")]
  .filter(e => (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.id));

for (const [w, h] of [[360, 800], [390, 844], [768, 1024], [1440, 900]]) {
  test(`every page at ${w}x${h}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    const page = await ctx.newPage();
    const shot = async (name: string) => { await page.waitForTimeout(700); expect(await fits(page), name).toEqual([]); await page.screenshot({ path: `${OUT}/${w}-${name}.png` }); };
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await shot("login");
    await page.getByRole("button", { name: "New here? Create an account" }).click();
    await shot("signup");
    await page.getByLabel("Email").fill(`shot-${w}-${Date.now()}@test.invalid`);
    await page.getByLabel("Password").fill("correct horse");
    await page.getByLabel("Delivery address").fill("12 MG Road");
    await page.getByLabel("Peanut").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator(".strip .dish").first()).toBeVisible();
    await shot("home");
    await page.goto("/#r-R001");
    await expect(page.locator(".it").first()).toBeVisible();
    await page.locator(".it").first().getByRole("button", { name: /^Add / }).click();
    await shot("restaurant");
    await page.goto("/#cart");
    await expect(page.getByRole("button", { name: /Confirm order/ })).toBeVisible();
    await shot("cart");
    await (w < 701 ? page.locator(".tabs button") : w < 1000 ? page.locator(".fab") : page.locator(".fab")).click();
    await page.getByLabel("Message to Genie").fill("show me some rice");
    await page.getByLabel("Message to Genie").press("Enter");
    await expect(page.locator(".gc").first()).toBeVisible();
    await shot("genie");
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: /Confirm order/ }).click();
    await expect(page.getByRole("heading", { name: "Your order is placed" })).toBeVisible();
    await shot("track");
    await page.goto("/#orders");
    await expect(page.locator(".order-row").first()).toBeVisible();
    await shot("orders");
    await page.goto("/#profile");
    await shot("profile");
    await page.getByLabel("Search dishes or restaurants").fill("paneer");
    await expect(page.locator(".dish").first()).toBeVisible();
    await shot("search");
    await ctx.close();
  });
}

test("load timing and bytes", async ({ browser }) => {
  for (const [name, vp] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    let t0 = Date.now();
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    console.log(`${name} login first visit: heading ${Date.now() - t0} ms`);
    await page.getByRole("button", { name: "New here? Create an account" }).click();
    await page.getByLabel("Email").fill(`time-${name}-${Date.now()}@test.invalid`);
    await page.getByLabel("Password").fill("correct horse");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator(".shop").first()).toBeVisible();
    for (const run of ["first visit (empty cache)", "reload"]) {
      if (run.startsWith("first")) await cdp.send("Network.clearBrowserCache");
      t0 = Date.now();
      await page.goto("/", { waitUntil: "commit" });
      await expect(page.getByRole("heading", { name: "Tell Genie what you feel like eating" })).toBeVisible();
      const heading = Date.now() - t0;
      await expect(page.locator(".shop").first()).toBeVisible();
      const shops = Date.now() - t0;
      await page.waitForLoadState("networkidle");
      const bytes = await page.evaluate(() => performance.getEntriesByType("resource").reduce((s, e) => s + (e as PerformanceResourceTiming).transferSize, 0)
        + (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).transferSize);
      console.log(`${name} home ${run}: heading ${heading} ms, restaurants ${shops} ms, ${Math.round(bytes / 1024)} KB transferred`);
    }
    await ctx.close();
  }
});
