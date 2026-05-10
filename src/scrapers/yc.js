import { chromium } from "playwright";

const YC_BASE = "https://www.ycombinator.com";
const DIRECTORY_URL = `${YC_BASE}/companies`;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {string | null | undefined} href
 */
function toAbsoluteYcUrl(href) {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `${YC_BASE}${trimmed}`;
  }
  return `${YC_BASE}/${trimmed.replace(/^\//, "")}`;
}

/**
 * @param {string} profileUrl
 */
function slugFromProfileUrl(profileUrl) {
  try {
    const u = new URL(profileUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const idx = parts.indexOf("companies");
    if (idx !== -1 && parts[idx + 1]) {
      return decodeURIComponent(parts[idx + 1]);
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Split pills into batch vs other labels when a batch-shaped tag exists.
 * @param {string[]} tags
 */
function tagsToBatchCategory(tags) {
  if (!tags?.length) return { batch: null, category: null };
  const batchPattern =
    /^[WSF]\d{2}$|^(Winter|Summer|Spring|Fall)\s+\d{4}$/i;
  const batchTag = tags.find((t) => batchPattern.test(t.trim())) ?? null;
  const rest = batchTag ? tags.filter((t) => t !== batchTag) : tags;
  const category = rest.length ? rest.join(", ") : null;
  return {
    batch: batchTag,
    category: batchTag ? category : tags.join(", ") || null,
  };
}

async function scrollDirectoryUntilStable(page) {
  await page.waitForSelector('a[class*="_company_"]', { timeout: 90_000 });

  let stableScrolls = 0;
  let prevCount = await page.locator('a[class*="_company_"]').count();

  while (stableScrolls < 3) {
    await page.evaluate(() =>
      window.scrollTo(0, document.body.scrollHeight),
    );
    await delay(1500);

    const count = await page.locator('a[class*="_company_"]').count();
    if (count === prevCount) {
      stableScrolls += 1;
    } else {
      stableScrolls = 0;
      prevCount = count;
    }
  }
}

/**
 * @returns {Promise<Array<{ href: string; name: string | null; description: string | null; tags: string[] }>>}
 */
async function collectDirectoryCards(page) {
  return page.locator('a[class*="_company_"]').evaluateAll((anchors) => {
    const norm = (s) => s?.replace(/\s+/g, " ").trim() ?? null;

    const pillSelectors = [
      '[class*="_pill_"]',
      '[class*="_coLabels_"] span',
      '[class*="_coLabels_"]',
    ];

    /** @type {Map<string, { href: string; name: string | null; description: string | null; tags: string[] }>} */
    const byHref = new Map();

    for (const a of anchors) {
      const rawHref = a.getAttribute("href");
      if (!rawHref) continue;

      const nameEl = a.querySelector('[class*="_coName_"]');
      const descEl = a.querySelector('[class*="_coDescription_"]');

      /** @type {Set<string>} */
      const tagSet = new Set();
      for (const sel of pillSelectors) {
        for (const el of a.querySelectorAll(sel)) {
          const t = norm(el.textContent);
          if (t) tagSet.add(t);
        }
      }

      const row = {
        href: rawHref,
        name: norm(nameEl?.textContent ?? null),
        description: norm(descEl?.textContent ?? null),
        tags: [...tagSet],
      };

      if (!byHref.has(rawHref)) byHref.set(rawHref, row);
    }

    return [...byHref.values()];
  });
}

/**
 * @param {import('playwright').Page} page
 * @param {string} profileUrl
 */
async function scrapeCompanyProfile(page, profileUrl) {
  await page.goto(profileUrl, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });

  return page.evaluate(() => {
    const norm = (s) => {
      const t = s?.replace(/\s+/g, " ").trim();
      return t ? t : null;
    };

    /** @type {{ name: string | null; title: string | null; linkedin_url: string | null }[]} */
    const founders = [];

    const headingEls = Array.from(
      document.querySelectorAll("h1, h2, h3, h4"),
    );
    const foundersHeading = headingEls.find(
      (el) => norm(el.textContent) === "Founders",
    );

    if (foundersHeading) {
      const section =
        foundersHeading.closest("section") ?? foundersHeading.parentElement;

      const scope =
        section ??
        foundersHeading.closest("div[class]") ??
        foundersHeading.parentElement;

      if (scope) {
        const h3List = Array.from(scope.querySelectorAll("h3")).filter(
          (h3) =>
            foundersHeading.compareDocumentPosition(h3) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        );

        for (const h3 of h3List) {
          const name = norm(h3.textContent);
          if (!name || /^founders$/i.test(name)) continue;

          let title = null;
          let n = h3.nextElementSibling;
          while (n && n.tagName !== "H3") {
            if (n.tagName === "P") {
              title = norm(n.textContent);
              break;
            }
            n = n.nextElementSibling;
          }

          let linkedin_url = null;

          const insideName = h3.querySelector(
            'a[href*="linkedin.com/in/"]',
          );
          if (insideName) linkedin_url = insideName.href;

          let scan = h3;
          const stop = h3List[h3List.indexOf(h3) + 1];
          while (!linkedin_url && scan && scan !== stop) {
            if (scan.matches?.('a[href*="linkedin.com/in/"]')) {
              linkedin_url = scan.href;
              break;
            }
            const nested = scan.querySelector?.('a[href*="linkedin.com/in/"]');
            if (nested) {
              linkedin_url = nested.href;
              break;
            }
            scan = scan.nextElementSibling;
          }

          if (!linkedin_url) {
            let card = h3.parentElement;
            for (let depth = 0; depth < 6 && card; depth += 1) {
              const li = card.querySelector?.('a[href*="linkedin.com/in/"]');
              if (li) {
                linkedin_url = li.href;
                break;
              }
              card = card.parentElement;
            }
          }

          founders.push({
            name,
            title,
            linkedin_url,
          });
        }
      }
    }

    const allAnchors = Array.from(document.querySelectorAll("a[href]"));

    let website = null;
    const websiteByText = allAnchors.find((a) => {
      const label = norm(a.textContent);
      return label === "Website" || /^website$/i.test(a.textContent?.trim() ?? "");
    });
    if (websiteByText) {
      website = websiteByText.href;
    } else {
      const fallback = allAnchors.find((a) => {
        const href = a.getAttribute("href") ?? "";
        return (
          /^https?:\/\//i.test(href) && !href.includes("ycombinator.com")
        );
      });
      if (fallback) website = fallback.href;
    }

    return {
      website: website || null,
      founders,
    };
  });
}

/**
 * Scrape the full YC startup directory and each company profile (founders, website).
 *
 * @returns {Promise<Array<{
 *   name: string | null;
 *   url: string | null;
 *   batch: string | null;
 *   category: string | null;
 *   description: string | null;
 *   source: 'yc';
 *   ycProfileUrl: string;
 *   founders: Array<{ name: string | null; title: string | null; linkedin_url: string | null }>;
 * }>>}
 */
export async function scrapeYC() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(DIRECTORY_URL, {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });

    await scrollDirectoryUntilStable(page);
    const cards = await collectDirectoryCards(page);

    /** @type {Awaited<ReturnType<typeof scrapeYC>>} */
    const results = [];

    for (const card of cards) {
      const profileUrl = toAbsoluteYcUrl(card.href);
      if (
        !profileUrl ||
        !profileUrl.includes(`${YC_BASE}/companies/`) ||
        profileUrl.replace(/\/$/, "") === DIRECTORY_URL.replace(/\/$/, "")
      ) {
        continue;
      }

      const slug = slugFromProfileUrl(profileUrl);
      const { batch, category } = tagsToBatchCategory(card.tags);

      let website = null;
      /** @type {Array<{ name: string | null; title: string | null; linkedin_url: string | null }>} */
      let founders = [];

      try {
        const detail = await scrapeCompanyProfile(page, profileUrl);
        website = detail.website ?? null;
        founders = Array.isArray(detail.founders) ? detail.founders : [];
      } catch {
        website = null;
        founders = [];
      }

      const name =
        card.name ??
        (slug ? slug.replace(/-/g, " ") : null);

      results.push({
        name,
        url: website,
        batch,
        category,
        description: card.description ?? null,
        source: "yc",
        ycProfileUrl: profileUrl,
        founders,
      });
    }

    return results;
  } finally {
    await browser.close();
  }
}
