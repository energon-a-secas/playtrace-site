import { ApiError, exactKeys, invalid } from './http.mjs';
import { validateGame } from './validation.mjs';
import { query, getGame } from './store.mjs';
import { listCategories } from './categories.mjs';

export const DETAIL_FIELDS = ['title', 'summary', 'category', 'stage', 'projectUrl', 'repositoryUrl', 'tags', 'platforms'];
export const detailsOf = game => Object.fromEntries(DETAIL_FIELDS.map(key => [key, game[key] ?? null]));
export const effectiveProjectUrl = (table='g') => `CASE WHEN json_type(o.details_json,'$.projectUrl') IS NOT NULL THEN json_extract(o.details_json,'$.projectUrl')
  WHEN EXISTS(SELECT 1 FROM project_facts f WHERE f.game_id=${table}.id AND f.field='projectUrl')
    THEN (SELECT json_extract(f.value_json,'$') FROM project_facts f WHERE f.game_id=${table}.id AND f.field='projectUrl')
  ELSE ${table}.project_url END`;

export async function applyDetails(db, games, onOverride = () => {}) {
  if (!games.length) return games;
  const rows = await query(db, 'SELECT o.game_id,o.details_json FROM json_each(?) j CROSS JOIN project_overrides o ON o.game_id=j.value', JSON.stringify(games.map(game => game.id))).all();
  const overrides = new Map(rows.results.map(row => [row.game_id, JSON.parse(row.details_json)]));
  const facts=await query(db,'SELECT f.game_id,f.field,f.value_json FROM json_each(?) j CROSS JOIN project_facts f ON f.game_id=j.value',JSON.stringify(games.map(game=>game.id))).all();
  const accepted=new Map();for(const row of facts.results){if(!accepted.has(row.game_id))accepted.set(row.game_id,{});accepted.get(row.game_id)[row.field]=JSON.parse(row.value_json);}
  return games.map(game => {
    const details = {...accepted.get(game.id),...overrides.get(game.id)};
    if (details) onOverride(game.id, details);
    return { ...game, ...details };
  });
}

export async function editDetails(db, id, body, admin, deps) {
  const source = await getGame(db, id);
  if (body?.mode === 'reset') exactKeys(body, ['mode', 'revision']);
  else if (body?.mode === 'edit') exactKeys(body, ['mode', 'revision', 'details']);
  else throw invalid();
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) throw invalid();
  let details = {};
  if (body.mode === 'edit') {
    const categories=await listCategories(db);
    exactKeys(body.details, DETAIL_FIELDS.filter(key => key !== 'repositoryUrl' || Object.hasOwn(body.details || {}, key)));
    body.details = {...body.details, repositoryUrl: body.details.repositoryUrl === undefined ? (await applyDetails(db, [source]))[0].repositoryUrl || null : body.details.repositoryUrl};
    validateGame({ ...source, ...body.details }, categories);
    details = Object.fromEntries(DETAIL_FIELDS.map(key => [key,
      typeof body.details[key] === 'string' ? body.details[key].trim() : body.details[key]]));
    // Reject whitespace-only or duplicate labels after trimming as well.
    for (const key of ['tags', 'platforms']) details[key] = details[key].map(value => value.trim());
    validateGame({ ...source, ...details }, categories);
  }
  const now = new Date(deps.now()).toISOString();
  const row = await query(db, `INSERT INTO project_overrides(game_id,details_json,updated_by,updated_at,revision)
    SELECT id,?,?,?,1 FROM games WHERE id=? AND status='published'
      AND NOT EXISTS(SELECT 1 FROM removals WHERE game_id=games.id)
      AND COALESCE((SELECT revision FROM project_overrides WHERE game_id=games.id),0)=?
    ON CONFLICT(game_id) DO UPDATE SET details_json=excluded.details_json,updated_by=excluded.updated_by,
      updated_at=excluded.updated_at,revision=project_overrides.revision+1
      WHERE project_overrides.revision=? RETURNING revision`, JSON.stringify(details), admin.subject, now, id, body.revision, body.revision).first();
  if (!row) {
    await getGame(db, id);
    throw new ApiError('EDIT_CONFLICT', 'This project was edited in another tab. Reload the saved details before saving again.', 409);
  }
  await query(db, "UPDATE app_meta SET value_json=json_set(value_json,'$.generatedAt',?) WHERE key='catalog'", now).run();
}
