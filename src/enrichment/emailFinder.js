import axios from "axios";
import pLimit from "p-limit";

const HUNTER_BASE = "https://api.hunter.io/v2";

/**
 * Find emails via Hunter domain search (requires HUNTER_API_KEY).
 * @param {{ domain: string; apiKey?: string }} opts
 * @returns {Promise<Array<{ email: string; confidence?: number; source: string }>>}
 */
export async function findEmailsByDomain({ domain, apiKey }) {
  const key = apiKey ?? process.env.HUNTER_API_KEY;
  if (!key) {
    throw new Error("HUNTER_API_KEY is not set");
  }

  const { data } = await axios.get(`${HUNTER_BASE}/domain-search`, {
    params: { domain, api_key: key },
    timeout: 30_000,
  });

  const emails = data?.data?.emails ?? [];
  return emails.map((row) => ({
    email: row.value,
    confidence:
      typeof row.confidence === "number" ? row.confidence : undefined,
    source: "hunter",
  }));
}

/**
 * Domain-search Hunter with bounded concurrency.
 * @param {string[]} domains
 * @param {{ apiKey?: string; concurrency?: number }} [options]
 */
export async function findEmailsForDomains(domains, options = {}) {
  const limit = pLimit(options.concurrency ?? 3);
  const chunks = await Promise.all(
    domains.map((domain) =>
      limit(() => findEmailsByDomain({ domain, apiKey: options.apiKey })),
    ),
  );
  return domains.map((domain, i) => ({ domain, emails: chunks[i] }));
}
