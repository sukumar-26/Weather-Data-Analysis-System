const { chromium } = require("playwright-core");

(async () => {
  const browser = await chromium.launch(process.env.SKYCAST_BROWSER_PATH
    ? { executablePath: process.env.SKYCAST_BROWSER_PATH, headless: true }
    : { channel: "msedge", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const base = process.env.SKYCAST_URL || "http://127.0.0.1:8000";
  const email = "travel-check-" + Date.now() + "@example.com";
  const password = "a long test password";
  try {
    await page.goto(base + "/#discover", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: /Discover places/ }).waitFor();
    await page.screenshot({ path: "../var/travel-landing-check.png", fullPage: true });
    await page.getByRole("button", { name: "Explore tourism" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Sign up" }).click();
    await dialog.getByLabel("Your name").fill("Travel Check");
    await dialog.getByLabel("Email address").fill(email);
    await dialog.getByLabel("Password").fill(password);
    await dialog.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("heading", { name: "Explore destinations" }).waitFor();
    await page.getByRole("button", { name: "Save Araku Valley" }).click();
    await page.getByRole("button", { name: "Remove Araku Valley" }).waitFor();
    await page.getByRole("button", { name: "Explore Araku Valley" }).click();
    await page.getByRole("heading", { name: "Araku Valley" }).waitFor();
    await page.getByRole("button", { name: "Plan a trip" }).click();
    await dialog.getByLabel("Trip name").fill("Hill weekend");
    await dialog.getByLabel("Start date").fill("2027-02-10");
    await dialog.getByLabel("End date").fill("2027-02-12");
    await dialog.getByLabel("Notes").fill("Bring a jacket");
    await dialog.getByRole("button", { name: "Save trip" }).click();
    await page.getByRole("heading", { name: "Hill weekend" }).waitFor();
    await page.getByRole("button", { name: "Edit" }).click();
    await dialog.getByLabel("Trip name").fill("Updated weekend");
    await dialog.getByRole("button", { name: "Save trip" }).click();
    await page.getByRole("heading", { name: "Updated weekend" }).waitFor();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("heading", { name: "Your trip list is empty" }).waitFor();
    await page.getByRole("button", { name: "Travel Check" }).click();
    await page.getByLabel("Hills").check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.getByText("Profile saved.").waitFor();
    await page.getByRole("button", { name: "Discover" }).click();
    await page.getByRole("button", { name: "Show map" }).click();
    await page.locator(".travel-map .leaflet-marker-icon").first().waitFor();
    await page.getByRole("button", { name: "Show cards" }).click();
    await page.screenshot({ path: "../var/travel-dashboard-check.png", fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error("Mobile overflow");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Login" }).waitFor();
    await page.getByRole("button", { name: "Login" }).click();
    await dialog.getByLabel("Email address").fill(email);
    await dialog.getByLabel("Password").fill(password);
    await dialog.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("heading", { name: "Explore destinations" }).waitFor();
    if (errors.length) throw new Error(errors.join("\n"));
    console.log("Travel browser check passed.");
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
