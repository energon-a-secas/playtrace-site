import { validateCatalog } from './collection.js';

// The hourly static export is the primary browse source: it is served by the
// page host, so a visit reads no database rows. The live, paginated API is the
// fallback when the export is missing or older than maxAge (a publish failed).
export const FRESH_SNAPSHOT_MS = 3 * 3600000;
export async function loadPublicSnapshot(signal, maxAge = 86400000) {
  const response = await fetch('/data/public-catalog.json', { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('The saved collection is unavailable.');
  const value = await response.json(), age = Date.now() - Date.parse(value.snapshotAt);
  // A small negative age tolerates a visitor clock that runs slightly behind.
  if (!Number.isFinite(age) || age < -600000 || age > maxAge) throw new Error('The saved collection is out of date.');
  return validateCatalog(value);
}
