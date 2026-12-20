const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

if (process.env.SKYCAST_CHECK_ISOLATED !== "1" || !process.env.SKYCAST_URL) {
  console.error("Set SKYCAST_CHECK_ISOLATED=1 and SKYCAST_URL to an isolated test server.");
  process.exit(2);
}
const base = process.env.SKYCAST_URL.replace(/\/$/, "");
const results = [];
const pageErrors = [];
const email = "site-check-" + Date.now() + "@example.com";
const password = "long site check password";

(async () => {
  const browser = await chromium.launch(process.env.SKYCAST_BROWSER_PATH
    ? { executablePath: process.env.SKYCAST_BROWSER_PATH, headless: true }
    : { channel: "msedge", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 },
    geolocation: { latitude: 16.96036, longitude: 82.23809 }, permissions: ["geolocation"] });
  await context.addInitScript(() => {
    window.__skycastTestNotifications = [];
    class TestNotification {
      static permission = "granted";
      static async requestPermission() { return "granted"; }
      constructor(title, options) { window.__skycastTestNotifications.push({ title, options }); }
    }
    Object.defineProperty(window, "Notification", { value: TestNotification, configurable: true });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const heading = (name) => page.getByRole("heading", { name, exact: true });
  const dialog = page.getByRole("dialog");
  async function check(name, fn) {
    try { await fn(); results.push({ name, status: "PASS" }); console.log("PASS", name); }
    catch (error) {
      results.push({ name, status: "FAIL", error: error.message.split("\n")[0] });
      console.log("FAIL", name, error.message.split("\n")[0]);
      await page.screenshot({ path: "../var/qa-failure-" + results.length + ".png", fullPage: true }).catch(() => {});
    }
  }
  try {
    await check("Health and API documentation", async () => {
      for (const path of ["/api/health", "/docs", "/openapi.json", "/api/destinations"]) {
        assert.equal((await context.request.get(base + path)).status(), 200, path);
      }
      assert.equal((await context.request.get(base + "/api/weather?latitude=91&longitude=0")).status(), 422);
    });
    await check("Landing, images and login gate", async () => {
      await page.goto(base, { waitUntil: "domcontentloaded" });
      await page.getByRole("navigation", { name: "Weather sections" }).waitFor();
      await button("Discover").click();
      await page.getByRole("heading", { name: /Discover places/ }).waitFor();
      const images = page.locator(".destination-card img");
      assert.equal(await images.count(), 3);
      for (const image of await images.all()) {
        await image.scrollIntoViewIfNeeded();
        await page.waitForFunction((img) => img.complete && img.naturalWidth > 0, await image.elementHandle());
      }
      await button("Explore tourism").click();
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await page.goto(base + "/#trips");
      await heading("Sign in to explore").waitFor();
      await page.goto(base + "/#discover");
    });
    await check("Registration and session persistence", async () => {
      await button("Sign up").click();
      await dialog.getByLabel("Your name").fill("QA Traveller");
      await dialog.getByLabel("Email address").fill(email);
      await dialog.getByLabel("Password").fill(password);
      await dialog.getByRole("button", { name: "Create account" }).click();
      await heading("Explore destinations").waitFor();
      await page.reload({ waitUntil: "domcontentloaded" });
      await heading("Explore destinations").waitFor();
      assert.equal((await (await context.request.get(base + "/api/auth/me")).json()).email, email);
    });
    await check("Search, categories, favorites and empty states", async () => {
      await page.locator(".travel-filters").getByRole("button", { name: "Beach", exact: true }).click();
      await heading("Explore destinations").waitFor();
      assert.equal(await page.locator(".destination-card").count(), 1);
      await button("Save Palolem Beach").click();
      await button("Remove Palolem Beach").waitFor();
      await page.locator(".travel-filters").getByRole("button", { name: "All", exact: true }).click();
      await button("Saved").click();
      assert.equal(await page.locator(".destination-card").count(), 1);
      await button("Saved").click();
      await page.getByLabel("Search destinations").fill("does-not-exist");
      await heading("No matching destinations").waitFor();
      await page.getByLabel("Search destinations").fill("");
    });
    await check("All destination guides, photos and weather", async () => {
      for (const name of ["Araku Valley", "Borra Caves", "Munnar", "Palolem Beach", "Coringa Wildlife Sanctuary"]) {
        await button("Explore " + name).click();
        await heading(name).waitFor();
        await heading("About this place").waitFor();
        await page.locator(".detail-temperature").waitFor({ timeout: 45000 });
        assert.ok(await page.getByRole("link", { name: /Read the tourism source/ }).getAttribute("href"));
        await button("← All destinations").click();
        await heading("Explore destinations").waitFor();
      }
    });
    await check("Travel map selection", async () => {
      await button("Show map").click();
      await page.locator(".travel-map .leaflet-marker-icon").first().waitFor();
      const cluster = page.locator(".travel-map-cluster").first();
      if (await cluster.isVisible()) await cluster.click();
      await page.locator('.travel-map-marker[title="Araku Valley"]').click({ timeout: 30000 });
      await heading("About this place").waitFor();
      await button("← All destinations").click();
    });
    await check("Trip validation, create, edit and delete", async () => {
      await button("My trips").first().click();
      await heading("My trips").waitFor();
      await button("New trip").click();
      await dialog.getByLabel("Trip name").fill("QA itinerary");
      await dialog.getByLabel("Start date").fill("2027-04-12");
      await dialog.getByLabel("End date").fill("2027-04-10");
      await dialog.getByLabel("Araku Valley").check();
      await dialog.getByRole("button", { name: "Save trip" }).click();
      await dialog.getByRole("alert").waitFor();
      await dialog.getByLabel("End date").fill("2027-04-15");
      await dialog.getByLabel("Munnar").check();
      await dialog.getByLabel("Notes").fill("QA notes");
      await dialog.getByRole("button", { name: "Save trip" }).click();
      await heading("QA itinerary").waitFor();
      await button("Edit").click();
      await dialog.getByLabel("Trip name").fill("QA updated itinerary");
      await dialog.getByRole("button", { name: "Save trip" }).click();
      await heading("QA updated itinerary").waitFor();
    });
    await check("Private data and account isolation", async () => {
      const other = await browser.newContext();
      try {
        assert.equal((await other.request.get(base + "/api/trips")).status(), 401);
        const registration = await other.request.post(base + "/api/auth/register", { data: {
          name: "Other QA", email: "other-" + email, password } });
        assert.equal(registration.status(), 201);
        assert.deepEqual(await (await other.request.get(base + "/api/trips")).json(), []);
        assert.deepEqual(await (await other.request.get(base + "/api/favorites")).json(), []);
        assert.equal((await other.request.post(base + "/api/auth/login", {
          headers: { Origin: "https://untrusted.example" }, data: { email, password } })).status(), 403);
      } finally { await other.close(); }
    });
    await check("Trip deletion and profile", async () => {
      page.once("dialog", (d) => d.accept());
      await button("Delete").click();
      await heading("Your trip list is empty").waitFor();
      await button("QA Traveller").click();
      await page.getByLabel("Display name").fill("QA Explorer");
      await page.getByLabel("Hills").check();
      await button("Save profile").click();
      await page.getByText("Profile saved.").waitFor();
      await button("Discover").click();
      await button("Saved").click();
      await button("Remove Palolem Beach").click();
      await page.getByText("No matching destinations").waitFor();
      await button("Saved").click();
    });
    await check("Destination weather handoff", async () => {
      await button("Explore Araku Valley").click();
      await button("Open full weather dashboard →").click();
      await heading("Araku Valley").waitFor({ timeout: 45000 });
      await page.getByRole("heading", { name: "The next 24 hours" }).waitFor();
      await page.getByRole("heading", { name: "7-day outlook" }).waitFor();
      await page.getByRole("heading", { name: "UV index" }).waitFor();
    });
    await check("Weather units, refresh, search and saved places", async () => {
      await page.getByRole("group", { name: "Temperature units" }).getByRole("button", { name: "F" }).click();
      await page.getByRole("group", { name: "Wind speed units" }).getByRole("button", { name: "mph" }).click();
      await page.getByRole("button", { name: "Refresh the forecast" }).click();
      const search = page.getByRole("combobox").first();
      await search.fill("Kakinada");
      await page.getByRole("option").first().click({ timeout: 30000 });
      await heading("Kakinada").waitFor({ timeout: 45000 });
      await button("Save place").click();
      await button("Saved places (1)").click();
      await page.getByRole("button", { name: /Remove .* from saved places/ }).click();
      await button("Saved places (0)").click();
    });
    await check("Device location", async () => {
      await button("Use my location").click();
      await page.getByText(/Location selected. Device accuracy/).waitFor({ timeout: 30000 });
      await page.locator(".hero-city").waitFor({ timeout: 45000 });
    });
    await check("Weather map, shared pin and editing", async () => {
      await page.getByRole("link", { name: "Explore", exact: true }).click();
      await page.locator(".leaflet-container").waitFor();
      await button("rain").click();
      await button("wind").click();
      await button("Select map center").click();
      await page.locator(".pin-preview-weather").waitFor({ timeout: 45000 });
      await page.getByLabel("Name for shared pin").fill("QA shared place");
      await button("Share pin").click();
      const row = page.locator(".shared-pin-row").filter({ hasText: "QA shared place" });
      await row.waitFor();
      await row.getByRole("button", { name: "Rename" }).click();
      await page.getByLabel("New pin name").fill("QA renamed place");
      await row.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByLabel("Search shared places").fill("QA renamed place");
      const renamed = page.locator(".shared-pin-row").filter({ hasText: "QA renamed place" });
      await renamed.waitFor();
      await renamed.getByRole("button", { name: "Remove" }).click();
      await renamed.waitFor({ state: "detached" });
    });
    await check("Weather tips, alerts, notifications and comparison", async () => {
      await button("Smart tips").click();
      await heading("What to wear").waitFor();
      await button("Alerts").click();
      await heading("India district warnings").waitFor();
      await heading("Browser notifications").waitFor();
      await button("Enable notifications").click();
      await button("Turn off notifications").waitFor();
      await button("Turn off notifications").click();
      await button("Compare cities").click();
      await page.locator(".compare-search input").fill("Mumbai");
      await page.locator(".compare-search [role=option]").first().click({ timeout: 30000 });
      await page.locator(".compare-card").nth(1).locator(".compare-temp").waitFor({ timeout: 45000 });
      await page.getByRole("button", { name: /Remove Mumbai from comparison/ }).click();
    });
    await check("Historical analysis and mobile layout", async () => {
      await button("Historical analysis").click();
      await heading("Mean temperature").waitFor({ timeout: 45000 });
      await button("90 days").click();
      await heading("Total precipitation").waitFor({ timeout: 45000 });
      for (const width of [768, 375, 320]) {
        await page.setViewportSize({ width, height: 812 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "Weather overflow at " + width);
      }
      await button("Discover").click();
      await heading("Explore destinations").waitFor();
      for (const width of [320, 375, 768]) {
        await page.setViewportSize({ width, height: 812 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "Travel overflow at " + width);
      }
    });
    await check("US official alerts", async () => {
      const us = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        const tab = await us.newPage();
        await tab.goto(base + "/#weather");
        await tab.getByRole("heading", { name: "Visakhapatnam" }).waitFor({ timeout: 45000 });
        await tab.getByRole("combobox").first().fill("New York");
        await tab.getByRole("option").filter({ hasText: "United States" }).first().click({ timeout: 30000 });
        await tab.getByRole("heading", { name: /New York/ }).waitFor({ timeout: 45000 });
        await tab.getByRole("link", { name: "Explore", exact: true }).click();
        const responsePromise = tab.waitForResponse((response) => response.url().includes("/api/alerts?"), { timeout: 45000 });
        await tab.getByRole("button", { name: "Alerts", exact: true }).click();
        const response = await responsePromise;
        assert.equal(response.status(), 200, "National Weather Service request failed");
        await tab.getByRole("link", { name: "National Weather Service" }).waitFor();
      } finally { await us.close(); }
    });
    await check("Logout, invalid login and valid login", async () => {
      await button("Sign out").click();
      await button("Login").waitFor();
      await button("Login").click();
      await dialog.getByLabel("Email address").fill(email);
      await dialog.getByLabel("Password").fill("incorrect password");
      await dialog.getByRole("button", { name: "Sign in" }).click();
      await dialog.getByRole("alert").waitFor();
      await dialog.getByLabel("Password").fill(password);
      await dialog.getByRole("button", { name: "Sign in" }).click();
      await page.getByRole("navigation", { name: "Weather sections" }).waitFor();
      await button("Discover").click();
      await heading("Explore destinations").waitFor();
    });
    await check("Browser runtime errors", async () => assert.deepEqual(pageErrors, []));
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(results, null, 2));
  if (results.some((result) => result.status === "FAIL")) process.exitCode = 1;
})().catch((error) => { console.error(error); process.exitCode = 1; });
