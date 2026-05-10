/**
 * Minimum interval between async operations (e.g. SMTP sends).
 * @param {number} minMs
 */
export function createRateLimiter(minMs) {
  let chain = Promise.resolve();

  return async function limit(fn) {
    chain = chain.then(async () => {
      const start = Date.now();
      try {
        return await fn();
      } finally {
        const elapsed = Date.now() - start;
        if (elapsed < minMs) {
          await new Promise((r) => setTimeout(r, minMs - elapsed));
        }
      }
    });
    return chain;
  };
}
