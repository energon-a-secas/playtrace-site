// The browse index is the public catalogue without the text and images that only
// an open project shows. Everything the list, search, filters and sorting use
// stays, except the end of long descriptions, which js/search-text.js loads for
// a search. js/project-detail.js loads the rest from /data/games/<id>.json.
const VERSION = 1;
const steamDetails = { headerUrl: null, description: '', screenshots: [], genres: [], features: [], developers: [], publishers: [] };
const listingDetails = { description: '', screenshots: [], provenance: {}, genres: [], tags: [], engines: [], inputs: [], languages: [], aiDisclosure: [] };
const listingOnly = ['image', 'evidence', 'note'];
const SUMMARY = 240;
const shorten = text => text.length > SUMMARY ? `${text.slice(0, SUMMARY)}…` : text;
const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

export function compactGame(game) {
  const { partial, distribution, ...kept } = game;
  const result = { ...kept, summary: shorten(game.summary), posts: game.posts.map(post => without(post, ['excerpt', 'assets', 'author'])) };
  // A card shows the poster whenever there is one.
  if (game.preview.posterUrl) result.preview = { ...game.preview, url: null };
  if (game.steam) result.steam = without(game.steam, Object.keys(steamDetails));
  if (game.availability) result.availability = without(game.availability, [...Object.keys(listingDetails), ...listingOnly]);
  return result;
}
export const compactCatalog = catalog => ({ ...catalog, compact: VERSION, games: catalog.games.map(compactGame) });
// The descriptions the index cut short, by project ID.
export const searchText = catalog => Object.fromEntries(catalog.games.filter(game => game.summary.length > SUMMARY).map(game => [game.id, game.summary]));

function expandGame(game) {
  const result = { ...game, partial: true, posts: game.posts.map(post => ({ ...post, author: game.author.name, excerpt: '' })) };
  if (game.steam) result.steam = { ...steamDetails, ...game.steam };
  if (game.availability?.metadataVersion === 2) result.availability = { ...listingDetails, ...game.availability };
  return result;
}
// Restores the catalogue schema, so the index passes the same validation as a
// live page. A value that is not compact is returned as it came.
export function expandCatalog(value) {
  if (value?.compact === undefined) return value;
  if (value.compact !== VERSION || !Array.isArray(value.games)) throw new Error('Unsupported browse index');
  const { compact, ...catalog } = value;
  return { ...catalog, games: value.games.map(expandGame) };
}
// A refresh can replace a completed project with its index entry. Only the
// fields both carry can say whether the project itself changed.
export function sameProject(a, b) {
  if (a === b) return true;
  const [left, right] = a.partial || b.partial ? [compactGame(a), compactGame(b)] : [a, b];
  return JSON.stringify(left) === JSON.stringify(right);
}
