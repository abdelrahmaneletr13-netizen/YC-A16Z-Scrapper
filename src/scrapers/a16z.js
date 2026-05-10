import { chromium } from "playwright";

/**
 * Scrape a16z portfolio directory (stub — extend URL & parsing).
 * @returns {Promise<Array<{ name: string; url?: string; batch?: string; category?: string; description?: string }>>}
 */
export async function scrapeA16Z() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto("https://a16z.com/portfolio/", {
      waitUntil: "networkidle",
      timeout: 60_000,
    });
    // TODO: parse portfolio grid — return normalized rows with source: 'a16z'
    return [];
  } finally {
    await browser.close();
  }
}
