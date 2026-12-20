const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

if (process.env.SKYCAST_CHECK_ISOLATED !== "1" || !process.env.SKYCAST_URL) {
  console.error("Set SKYCAST_CHECK_ISOLATED=1 and SKYCAST_URL to an isolated test server.");
  process.exit(2);
}

(async () => {
  const browser = await chromium.launch(process.env.SKYCAST_BROWSER_PATH
    ? { executablePath: process.env.SKYCAST_BROWSER_PATH, headless: true }
    : { channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const base = process.env.SKYCAST_URL.replace(/\/$/, "");
  try {
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Weather" }).waitFor();
    await page.getByRole("navigation", { name: "Weather sections" }).waitFor();
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Your name").fill("Map Tester");
    await dialog.getByLabel("Email address").fill("map-check-" + Date.now() + "@example.com");
    await dialog.getByLabel("Password").fill("long map check password");
    await dialog.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Discover" }).click();
    await page.getByRole("heading", { name: "Find places nearby" }).waitFor();
    await page.getByRole("heading", { name: /Discover places.*Follow the sky/ }).waitFor();
    await page.getByRole("button", { name: "Find places nearby" }).click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), "nearby-heading");
    console.log("PASS dashboard banner and map shortcut");
    await page.locator(".nearby-item-select").first().waitFor({ timeout: 30000 });
    assert.ok(await page.locator(".nearby-item-select").count() >= 3);
    if (process.env.SKYCAST_REVIEW_IMAGE) {
      await page.locator(".nearby-map .leaflet-marker-icon").first().waitFor();
      await page.locator(".nearby-map .leaflet-tile-loaded").first().waitFor({ timeout: 15000 }).catch(() => {});
      await page.locator(".nearby-explorer").screenshot({ path: process.env.SKYCAST_REVIEW_IMAGE });
    }
    console.log("PASS initial map and saved attractions");

    await page.getByLabel("Search city or landmark").fill("Kakinada");
    await page.getByRole("button", { name: "Search places" }).click();
    await page.locator(".nearby-search-results button").filter({ hasText: "Kakinada" }).first().click();
    await page.locator(".nearby-map-caption").getByText("Kakinada", { exact: true }).waitFor();
    const coringa = page.locator(".nearby-item-select").filter({ hasText: "Coringa Wildlife Sanctuary" });
    await coringa.waitFor({ timeout: 30000 });
    await coringa.click();
    await page.locator(".nearby-item-details").getByRole("link", { name: /Read guide/ }).waitFor();
    assert.match(await page.locator(".nearby-item-details a").getAttribute("href"), /wikipedia\.org/);
    console.log("PASS city search, attraction details and source link");

    await page.getByLabel("Search radius").selectOption("15");
    await page.getByRole("heading", { name: "Attractions within 15 km" }).waitFor();
    await page.locator(".nearby-map .leaflet-marker-icon").first().waitFor();
    await page.locator(".nearby-map").click({ position: { x: 80, y: 80 } });
    await page.locator(".nearby-map-caption").getByText(/Selected map point|Near /).waitFor();
    console.log("PASS radius and map point selection");

    await page.getByLabel("Search city or landmark").fill("Goa");
    await page.getByRole("button", { name: "Search places" }).click();
    await page.locator(".nearby-search-results button").filter({ hasText: "Goa" }).first().click();
    await page.locator(".nearby-item-select").first().waitFor({ timeout: 30000 });
    await page.locator(".nearby-item-select").first().click();
    await page.locator(".nearby-item-details").getByRole("button", { name: "Weather" }).click();
    await page.getByRole("navigation", { name: "Weather sections" }).waitFor({ timeout: 30000 });
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Discover" }).click();
    await page.getByRole("heading", { name: "Find places nearby" }).waitFor();
    console.log("PASS attraction weather navigation");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".nearby-map").waitFor();
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth }));
    assert.ok(dimensions.scroll <= dimensions.width, JSON.stringify(dimensions));
    assert.deepEqual(errors, []);
    console.log("PASS mobile layout and no browser errors");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
