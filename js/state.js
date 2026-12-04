import { createStore } from './neorgon-persist.js';
import { defaults, readLocation, validateCatalog } from './collection.js';
import { apiConfigured, request } from './api.js';
import { loadPublicSnapshot, FRESH_SNAPSHOT_MS } from './catalog-snapshot.js';
import { favorites } from './favorites.js';
const preferences = createStore({ key: 'playtrace-site:collection', version: 1 });
export const state = { ...defaults, games: [], catalog: null, status: 'loading', loaded: false, error: '', visibleLimit: 60, catalogPartial: false, catalogTotal: null, catalogSnapshot: false,
  isAdmin: false, service: null, serviceError: '', signedIn: false, userId: null, follows: [], prices: [], accountLoaded: false,
  accountError: '', detail: null, detailSignals: null, detailSignalError: '', accountBusy: false };
export function restoreLocation() {
  Object.assign(state, readLocation(location.href, preferences.load({})?.view === 'list' ? 'list' : 'grid'));
  if (document.body.dataset.page === 'profile') state.following = true;
}
export function saveView() { return preferences.save({ view: state.view }); }
let requestNumber = 0;
// The archive publishes a new revision now and then; a visit that spans one
// starts over once from the first page instead of showing an error.
const changed = () => Object.assign(new Error('The archive changed while loading. Please refresh for the latest collection.'), { code: 'CATALOG_CHANGED' });
let activeRequest;
export async function loadCatalog(render) {
  const number = ++requestNumber;
  activeRequest?.abort(); activeRequest = new AbortController();
  const controller = activeRequest;
  const timer = setTimeout(() => controller.abort(), 60000);
  // First visits render each page immediately. A refresh of a complete archive
  // is replaced atomically so an open project is not mistaken for a removal.
  const progressive = !state.loaded || state.catalogPartial;
  state.status = 'loading'; state.error = ''; render();
  try {
    let value, fresh = null;
    // A recent hourly export is the same public catalogue without a database
    // read per visit. Only a missing or stale export falls through to the API.
    if (apiConfigured) try { fresh = await loadPublicSnapshot(controller.signal, FRESH_SNAPSHOT_MS); }
    catch (error) { if (controller.signal.aborted) throw error; }
    if (number !== requestNumber) return;
    if (fresh) value = fresh;
    else if (apiConfigured) {
      for (let attempt = 0; ; attempt++) try {
      const pages = [], seen = new Set(), gameIds = new Set(), postIds = new Set();
      let cursor = '', revision, total;
      do {
        const page = validateCatalog(await request(`/catalog?pageSize=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal: controller.signal }));
        if (number !== requestNumber) return;
        if (page.pagination !== undefined && (!page.pagination || typeof page.pagination !== 'object'
          || (page.pagination.nextCursor !== null && (typeof page.pagination.nextCursor !== 'string' || !page.pagination.nextCursor)))) throw new Error('The archive page could not be read. Please try again.');
        if (revision && page.generatedAt !== revision) throw changed();
        revision = page.generatedAt;
        const count = page.pagination?.total ?? page.games.length;
        if (!Number.isInteger(count) || count < 0 || (total !== undefined && count !== total)) throw changed();
        total = count;
        for (const game of page.games) {
          if (gameIds.has(game.id) || game.posts.some(post => postIds.has(post.id))) throw changed();
          gameIds.add(game.id); game.posts.forEach(post => postIds.add(post.id));
        }
        pages.push(...page.games);
        value = { ...page, games: [...pages] };
        cursor = page.pagination?.nextCursor ?? '';
        if (cursor && (typeof cursor !== 'string' || cursor.length > 200 || seen.has(cursor))) throw new Error('The next archive page could not be read. Please try again.');
        if (pages.length > total || (cursor && !page.games.length) || (!cursor && pages.length !== total)) throw new Error('The archive page was incomplete. Please try again.');
        if (cursor) seen.add(cursor);
        if (progressive) {
          state.catalog = value; state.games = value.games; state.loaded = true;
          favorites.setAliases(state.games);state.follows=favorites.ids(state.userId);
          if (state.category !== 'all' && !value.categories.some(category=>category.id===state.category)) state.category='all';
          state.catalogTotal = total; state.catalogPartial = Boolean(cursor); render();
        }
      } while (cursor);
      break;
      } catch (error) { if (error.code !== 'CATALOG_CHANGED' || attempt || number !== requestNumber) throw error; }
    }
    else {
      const response = await fetch('/data/catalog.json', { signal: controller.signal, cache: 'no-cache' });
      if (!response.ok) throw new Error('The collection could not be loaded. Please try again.');
      value = await response.json();
    }
    const catalog = validateCatalog(value);
    if (number !== requestNumber) return;
    state.catalog = catalog; state.games = catalog.games; state.loaded = true; state.status = 'ready';
    if (state.category !== 'all' && !catalog.categories.some(category=>category.id===state.category)) state.category='all';
    state.catalogTotal = catalog.games.length; state.catalogPartial = false; state.catalogSnapshot = false;
  } catch (error) {
    if (number !== requestNumber) return;
    if (!state.loaded && !controller.signal.aborted && (error.code === 'SERVICE_UNAVAILABLE' || error instanceof TypeError)) {
      try {
        const catalog = await loadPublicSnapshot(controller.signal);
        if (number !== requestNumber) return;
        state.catalog = catalog; state.games = catalog.games; state.loaded = true; state.catalogSnapshot = true;
        state.catalogTotal = catalog.games.length; state.catalogPartial = false;
        if (state.category !== 'all' && !catalog.categories.some(category=>category.id===state.category)) state.category='all';
      } catch { /* Keep the live-service error if a recent export is unavailable. */ }
    }
    state.status = 'error'; state.error = error.name === 'AbortError' ? 'The collection took too long to load. Please try again.' : error.message;
  } finally { clearTimeout(timer); if (number === requestNumber) { favorites.setAliases(state.games);state.follows=favorites.ids(state.userId);render(); } }
}
export async function loadService(render) {
  if (!apiConfigured) { state.serviceError = 'Account features are coming soon.'; render(); return; }
  try { state.service = await request('/status'); state.serviceError = ''; }
  catch { state.service = null; state.serviceError = 'Account features are temporarily unavailable.'; }
  render();
}
