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
    await page.goto(process.env.SKYCAST_URL || "http://127.0.0.1:8000", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Visakhapatnam" }).waitFor({ timeout: 30000 });
    await page.getByRole("link", { name: "Explore" }).click();
    await page.locator(".leaflet-container").waitFor({ timeout: 20000 });
    await page.locator(".map-sample").first().waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "wind", exact: true }).click();
    await page.getByRole("button", { name: "Smart tips" }).click();
    await page.getByRole("heading", { name: "What to wear" }).waitFor();
    await page.getByRole("button", { name: "Alerts" }).click();
    await page.getByRole("heading", { name: "Official alerts" }).waitFor();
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
