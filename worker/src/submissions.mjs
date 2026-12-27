import { exactKeys, invalid, notFound, ApiError } from './http.mjs';
import { query, meta, importCatalog } from './store.mjs';
import { guestIdentity } from './feedback.mjs';
import { guestWriteLimit } from './limits.mjs';
import { acquire, release } from './lease.mjs';
import { listCategories } from './categories.mjs';
import { text, httpsUrl, canonicalProjectUrl } from './validation.mjs';
import { MAKER_NAME, MAKER_SUBMISSION, submissionPlatforms, submissionStages, submissionLimits } from '../../js/maker-submissions.js';

const FIELDS = ['title', 'maker', 'projectUrl', 'summary', 'aiUse', 'category', 'stage', 'platforms', 'permission'];
const MAX_OPEN = 200;
const listed = (db, canonical) => query(db, `SELECT id FROM games WHERE project_url=? AND +status='published'
  AND NOT EXISTS(SELECT 1 FROM removals WHERE game_id=games.id) LIMIT 1`, canonical).first();
const line = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;

function field(value, name, message) {
  const [min, max] = submissionLimits[name];
  if (typeof value !== 'string' || value.length < min || value.length > max) throw invalid(message);
  return text(value, max, min);
}
async function validated(db, body) {
  exactKeys(body, FIELDS);
  const title = field(line(body.title), 'title', 'Give the game a name of 2 to 120 characters.');
  const summary = field(line(body.summary), 'summary', 'Describe the game in 40 to 600 characters.');
  const aiUse = field(line(body.aiUse), 'aiUse', 'Say how AI helped in 10 to 400 characters.');
  const maker = line(body.maker);
  if (typeof maker !== 'string' || !MAKER_NAME.test(maker)) throw invalid('Use a maker or studio name of 2 to 40 letters and numbers.');
  httpsUrl(body.projectUrl);
  const canonicalUrl = canonicalProjectUrl(body.projectUrl);
  if (!canonicalUrl) throw invalid('Link to the page where people can play or get the game, not a post, video or image.');
  if (!(await listCategories(db)).some(category => category.id === body.category)) throw invalid('Choose a genre from the list.');
  if (!submissionStages.includes(body.stage)) throw invalid('Choose a development stage.');
  if (!Array.isArray(body.platforms) || !body.platforms.length || new Set(body.platforms).size !== body.platforms.length
    || body.platforms.some(platform => !submissionPlatforms.includes(platform))) throw invalid('Choose where the game runs.');
  if (body.permission !== true) throw invalid('Confirm that you made this game or may list it.');
  return { title, maker, canonicalUrl, projectUrl: new URL(body.projectUrl).href, details: { summary, aiUse, category: body.category, stage: body.stage, platforms: body.platforms } };
}
export async function submitGame(db, env, request, body, deps) {
  const entry = await validated(db, body), reporter = await guestIdentity(request, env);
  await guestWriteLimit(db, env, request, reporter, 'submission', { browser: 5, network: 10 }, deps.now(), 'Your earlier games are saved. Please wait before sending another.');
  const game = await listed(db, entry.canonicalUrl);
  if (game) return { status: 'listed', gameId: game.id };
  const row = await query(db, `INSERT INTO game_submissions(id,title,maker,project_url,canonical_url,details_json,reporter_hash,created_at)
    SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM game_submissions WHERE status='open')<?
    ON CONFLICT DO NOTHING RETURNING id`, crypto.randomUUID(), entry.title, entry.maker, entry.projectUrl, entry.canonicalUrl,
  JSON.stringify(entry.details), reporter, new Date(deps.now()).toISOString(), MAX_OPEN).first();
  if (row) return { status: 'open' };
  if (await query(db, "SELECT id FROM game_submissions WHERE canonical_url=? AND status='open'", entry.canonicalUrl).first()) return { status: 'waiting' };
  throw new ApiError('RATE_LIMITED', 'Many games are waiting for review. Please try again in a few days.', 429, 86400);
}
export async function ownSubmissions(db, env, request) {
  const rows = await query(db, `SELECT title,status,game_id,created_at FROM game_submissions WHERE reporter_hash=?
    ORDER BY created_at DESC LIMIT 20`, await guestIdentity(request, env)).all();
  return { entries: rows.results.map(row => ({ title: row.title, status: row.status, gameId: row.game_id, createdAt: row.created_at })) };
}
export async function submissionQueue(db, status) {
  if (!['open', 'approved', 'rejected'].includes(status || 'open')) throw invalid();
  const rows = await query(db, `SELECT id,title,maker,project_url,details_json,created_at,status,game_id,admin_note FROM game_submissions
    WHERE status=? ORDER BY created_at DESC,id LIMIT 200`, status || 'open').all();
  return { entries: rows.results.map(row => ({ id: row.id, title: row.title, maker: row.maker, projectUrl: row.project_url, ...JSON.parse(row.details_json),
    createdAt: row.created_at, status: row.status, gameId: row.game_id, adminNote: row.admin_note })) };
}
// The submission ID decides the game ID, so repeating an approval that failed
// halfway updates the same game instead of listing it twice.
export function submittedGame(row, at) {
  const { aiUse, ...details } = JSON.parse(row.details_json), id = `pt${row.id.replaceAll('-', '').slice(0, 10)}`;
  return { id: `g_${id}`, title: row.title, author: { name: row.maker, url: row.project_url }, ...details, tags: [],
    projectUrl: row.project_url, reviewStatus: 'reviewed', firstSeenAt: at, updatedAt: at,
    preview: { kind: 'link', url: null, posterUrl: null, alt: row.title, storage: 'external', rights: 'source-linked', sourceUrl: row.project_url },
    posts: [{ id, url: row.project_url, title: row.title, author: row.maker, createdAt: at, kind: details.stage === 'released' ? 'release' : 'showcase',
      excerpt: `How AI helped: ${aiUse}`, flair: null, inclusion: MAKER_SUBMISSION, assets: [] }] };
}
export async function resolveSubmission(db, id, body, admin, deps) {
  exactKeys(body, ['status', 'note']); text(body.note, 1200, 0);
  if (!['approved', 'rejected'].includes(body.status)) throw invalid();
  const busy = () => new ApiError('SERVICE_UNAVAILABLE', 'The collection is being updated. Please try again in a minute.', 503, 60);
  // Collection also rewrites the catalogue header, so both use its lock.
  const lock = body.status === 'approved' ? await acquire(db, 'ingestion_lock', deps.now(), 120000) : null;
  if (body.status === 'approved' && !lock) throw busy();
  try {
    const row = await query(db, "SELECT * FROM game_submissions WHERE id=? AND status='open'", id).first();
    if (!row) throw notFound();
    const at = new Date(deps.now()).toISOString();
    let gameId = null;
    if (body.status === 'approved') {
      const game = submittedGame(row, at), other = await listed(db, row.canonical_url);
      if (other && other.id !== game.id) throw invalid('This game is already in the collection. Reject the submission instead.');
      const head = await meta(db, 'catalog');
      if (!head) throw busy();
      const result = await importCatalog(db, { ...head, generatedAt: at, categories: await listCategories(db), games: [game] });
      if (!result.importedGames) throw invalid('This game was removed before and cannot be listed again.');
      gameId = game.id;
    }
    await query(db, `UPDATE game_submissions SET status=?,game_id=?,admin_note=?,resolved_by=?,resolved_at=? WHERE id=? AND status='open'`,
      body.status, gameId, body.note.trim(), admin.subject, at, id).run();
    return { id, status: body.status, gameId };
  } finally { if (lock) await release(db, 'ingestion_lock', lock); }
}
