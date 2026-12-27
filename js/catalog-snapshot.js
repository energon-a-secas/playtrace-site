import { validateCatalog } from './collection.js';
import { expandCatalog } from './catalog-compact.js';

// The static export is the primary browse source: it is served by the page
// host, so a visit reads no database rows. GitHub runs the hourly publish only
// a few times a day, so a day-old export is topped up with the live first page
// (the newest 200 updates, one cached request). The full paginated walk is the
// fallback when the export is missing, too old, or more than a page behind.
export async function loadPublicSnapshot(signal, maxAge = 86400000) {
  const response = await fetch('/data/browse-catalog.json', { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('The saved collection is unavailable.');
  const value = await response.json(), age = Date.now() - Date.parse(value.snapshotAt);
  // A small negative age tolerates a visitor clock that runs slightly behind.
  if (!Number.isFinite(age) || age < -600000 || age > maxAge) throw new Error('The saved collection is out of date.');
  return validateCatalog(expandCatalog(value));
}

const newestFirst = (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
export async function loadCurrentCatalog(request, signal) {
  let snapshot;
  try { snapshot = await loadPublicSnapshot(signal, 86400000); } catch (error) { if (signal?.aborted) throw error; return null; }
  const page = validateCatalog(await request('/catalog?pageSize=200', { signal }));
  const total = page.pagination?.total;
  if (!Number.isInteger(total)) return null;
  const newest = snapshot.games.reduce((max, game) => game.updatedAt > max ? game.updatedAt : max, '');
  // The live page is newest first: it must reach back past the export's newest
  // update, or more changed since the export than one page can carry.
  if (page.pagination.nextCursor && page.games.at(-1)?.updatedAt > newest) return null;
  const games = new Map(snapshot.games.map(game => [game.id, game]));
  for (const game of page.games) games.set(game.id, game);
  try {
    // Removals and merges leave stale rows or shared source posts behind; the
    // count and the validator catch both and send the caller to the full walk.
    const merged = validateCatalog({ ...page, pagination: undefined, games: [...games.values()].sort(newestFirst) });
    if (merged.games.length !== total) return null;
    delete merged.pagination;
    return merged;
  } catch { return null; }
}
