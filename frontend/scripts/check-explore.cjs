// Run with the SkyCast server running. Uses an installed Microsoft Edge browser.
const { chromium } = require("playwright-core");

(async () => {
  const browser = await chromium.launch({
    ...(process.env.SKYCAST_BROWSER_PATH
      ? { executablePath: process.env.SKYCAST_BROWSER_PATH }
      : { channel: "msedge" }),
    headless: true,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto((process.env.SKYCAST_URL || "http://127.0.0.1:8000") + "/#weather", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Visakhapatnam" }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Save place", exact: true }).click();
    await page.getByRole("button", { name: /Saved places/ }).click();
    await page.getByRole("button", { name: "Remove Visakhapatnam from saved places" }).click();
    await page.getByRole("button", { name: /Saved places/ }).click();
    await page.getByRole("link", { name: "Explore" }).click();
    await page.locator(".leaflet-container").waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "wind", exact: true }).click();
    await page.getByRole("button", { name: "Select map center" }).click();
    await page.locator(".selected-map-pin").waitFor();
    await page.getByText("Pinned location", { exact: true }).waitFor();
    await page.locator(".pin-preview-weather").waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Remove selected pin" }).click();
    await page.locator(".selected-map-pin").waitFor({ state: "detached" });
    await page.locator(".leaflet-weather-map").click({ position: { x: 100, y: 100 } });
    await page.locator(".selected-map-pin").waitFor();
    await page.locator(".pin-preview-weather").waitFor({ timeout: 30000 });
    await page.locator(".pin-preview-heading strong").waitFor();
    await page.getByText(/Direction from|At Visakhapatnam/).waitFor();
    if (process.env.SKYCAST_CHECK_SHARING === "1") {
      const name = `SkyCast check ${Date.now()}`;
      await page.getByLabel("Name for shared pin").fill(name);
      await page.getByRole("button", { name: "Share pin" }).click();
      await page.locator(".shared-pin-row").filter({ hasText: name }).waitFor();
      try {
        const renamed = `${name} renamed`;
        const row = page.locator(".shared-pin-row").filter({ hasText: name });
        await row.getByRole("button", { name: "Rename" }).click();
        await page.getByLabel("New pin name").fill(renamed);
        await row.getByRole("button", { name: "Save", exact: true }).click();
        await page.getByLabel("Search shared places").fill(renamed);
        await page.locator(".shared-pin-row").filter({ hasText: renamed }).waitFor();
        const visitor = await browser.newPage();
        try {
          await visitor.goto((process.env.SKYCAST_URL || "http://127.0.0.1:8000") + "/#weather", { waitUntil: "domcontentloaded" });
          await visitor.locator(".shared-pin-row").filter({ hasText: name }).waitFor({ timeout: 30000 });
        } finally { await visitor.close(); }
      } finally {
        await page.locator(".shared-pin-row").filter({ hasText: name }).getByRole("button", { name: "Remove" }).click();
      }
    }
    await page.locator(".map-sample").first().waitFor({ timeout: 45000 });
    await page.getByRole("button", { name: "Smart tips" }).click();
    await page.getByRole("heading", { name: "What to wear" }).waitFor();
    await page.getByRole("button", { name: "Alerts" }).click();
    await page.getByRole("heading", { name: "Official alerts" }).waitFor();
    await page.getByRole("heading", { name: "India district warnings" }).waitFor();
    await page.getByRole("button", { name: "Compare cities" }).click();
    await page.getByRole("heading", { name: "Compare cities" }).waitFor();
    await page.locator(".compare-search input").fill("Kakinada");
    await page.locator(".compare-search [role=option]").first().click({ timeout: 30000 });
    await page.locator(".compare-card").nth(1).locator(".compare-temp").waitFor({ timeout: 45000 });
    await page.getByRole("button", { name: /Remove Kakinada from comparison/ }).click();
    await page.getByRole("button", { name: "Historical analysis" }).click();
    await page.getByText("Mean temperature").waitFor({ timeout: 30000 });
    const history = page.waitForResponse((response) => response.url().includes("/api/history?") && response.ok());
    await page.getByRole("button", { name: "90 days" }).click();
    await history;
    await page.getByText("Total precipitation").waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (errors.length || overflow) throw new Error(JSON.stringify({ errors, mobileOverflow: overflow }));
    console.log("Explore browser check passed.");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
