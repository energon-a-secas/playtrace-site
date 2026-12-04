// Where a publication reads its data from. The live API can be briefly
// unavailable, or out of its daily D1 read quota until 00:00 UTC (the worker
// answers 503). A scheduled refresh then has nothing new to publish and skips;
// a code push still ships, rebuilt from the data already deployed.
export const site = 'https://playtrace.neorgon.com';

export class ApiUnavailable extends Error {
  constructor(message, status = null) { super(message); this.name = 'ApiUnavailable'; this.status = status; }
}
const transient = status => status === 429 || status >= 500;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Retries network failures, timeouts, 429 and 5xx. Other statuses return as they
// are, so callers keep their own validation. Retry-After is honored up to two
// minutes. Each attempt gets its own timeout: a caller's single timeout signal
// would already be spent and abort every retry at once.
export function retryingFetch(fetcher = fetch, { attempts = 3, delays = [15000, 45000], timeout = 30000, wait = pause } = {}) {
  return async (url, { signal, ...options } = {}) => {
    for (let attempt = 1; ; attempt++) {
      let response, failure;
      try { response = await fetcher(url, { ...options, signal: AbortSignal.timeout(timeout) }); } catch (error) { failure = error; }
      if (response && !transient(response.status)) return response;
      if (attempt >= attempts) {
        if (response) return response;
        throw new ApiUnavailable(`The API could not be reached: ${failure?.message || failure}.`);
      }
      const after = Number(response?.headers?.get('Retry-After'));
      const delay = Number.isFinite(after) && after > 0 ? Math.min(after * 1000, 120000) : delays[Math.min(attempt - 1, delays.length - 1)];
      console.warn(`${new URL(url).pathname} ${response ? `returned HTTP ${response.status}` : 'failed'}; retrying in ${Math.round(delay / 1000)}s (attempt ${attempt + 1} of ${attempts}).`);
      await wait(delay);
    }
  };
}
export function unavailableStatus(response, what) {
  if (transient(response.status)) throw new ApiUnavailable(`${what} returned HTTP ${response.status}; keeping the existing deployment.`, response.status);
}

// The deployed catalogue, insights and highlights come from one build, so they
// describe the same revision. Their original snapshotAt is kept, so browsers
// still treat an old snapshot as old.
export async function deployedSources(fetcher = fetch) {
  async function read(file) {
    const response = await fetcher(`${site}/data/${file}`, { signal: AbortSignal.timeout(30000), cache: 'no-store' });
    if (!response.ok) throw new Error(`The deployed ${file} could not be read (HTTP ${response.status}).`);
    return response.json();
  }
  const [catalog, insights, highlights] = await Promise.all(['public-catalog.json', 'community-insights.json', 'highlights.json'].map(read));
  return { catalog, insights, highlights };
}
