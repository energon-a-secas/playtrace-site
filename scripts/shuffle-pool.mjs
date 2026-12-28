// The games /shuffle/ deals: only ones a visitor can open right now, with just
// the fields that page shows. Everything else stays on the project page.
import { makerLabel } from '../js/maker-submissions.js';
import { sourceOnlySummary } from '../js/collection.js';
import { previewUrl } from '../js/game-page-view.js';
import { playLabel } from '../js/icons.js';
import { demoPlayUrl } from '../js/steam-demo.js';
import { destinationHost, linkBroken } from '../js/link-health.js';

const SUMMARY = 170;
// A repository is source code and a file transfer expires: neither is a game to open.
const notAGame = game => game.distribution?.kind === 'repository' || ['repository', 'file-transfer'].includes(destinationHost(game.projectUrl)?.kind);
export const openNow = game => ['playable', 'released'].includes(game.stage) && Boolean(game.projectUrl) && !linkBroken(game) && !notAGame(game);

export function shortSummary(game) {
  if (sourceOnlySummary(game)) return '';
  const text = game.summary.replace(/\s+/g, ' ').trim();
  if (text.length <= SUMMARY) return text;
  const cut = text.lastIndexOf(' ', SUMMARY);
  return `${text.slice(0, cut > 90 ? cut : SUMMARY).replace(/[\s,;:.]+$/, '')}…`;
}
export function shuffleEntry(game) {
  const posts = game.posts.map(post => post.createdAt).filter(value => Number.isFinite(Date.parse(value))).sort();
  const summary = shortSummary(game), art = previewUrl(game);
  return {
    id: game.id, title: game.title, maker: makerLabel(game), genre: game.category,
    ...(summary ? { summary } : {}), ...(art ? { art } : {}),
    play: demoPlayUrl(game) || game.projectUrl, label: playLabel(game),
    ...(game.platforms.includes('Browser') ? { browser: 1 } : {}),
    first: game.firstSeenAt.slice(0, 10), latest: game.updatedAt.slice(0, 10),
    // One post has no history to draw, so its date is not repeated here.
    ...(posts.length > 1 ? { posts: posts.map(value => new Date(value).toISOString().replace('.000Z', 'Z')) } : {}),
  };
}
// Sorted by ID so the file only changes when the games do; the page shuffles.
export function shufflePool(catalog) {
  const games = catalog.games.filter(openNow).sort((a, b) => a.id.localeCompare(b.id)).map(shuffleEntry);
  const used = new Set(games.map(game => game.genre));
  return { generatedAt: catalog.generatedAt, genres: Object.fromEntries(catalog.categories.filter(category => used.has(category.id)).map(category => [category.id, category.label])), games };
}
