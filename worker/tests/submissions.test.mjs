import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureEnv, fixtureWorker, fixtureCatalog, fixtureGame, request, token, NOW } from './helpers.mjs';
import { importCatalog, catalog } from '../src/store.mjs';
import { validateCatalog } from '../../js/collection.js';
import { refreshSourceBatch } from '../src/source-evidence.mjs';
import { refreshReferences } from '../src/references.mjs';
import { likelyRepost } from '../src/duplicates.mjs';
import { directGame, makerLabel } from '../../js/maker-submissions.js';

const OWNER = 'luciano.adonis.villarroel@gmail.com';
const adminEnv = () => fixtureEnv(undefined, { CLERK_SECRET_KEY: `sk_test_${'a'.repeat(40)}` });
const adminWorker = () => fixtureWorker(async () => Response.json({ id: 'user_a', primary_email_address_id: 'email_1', banned: false, locked: false,
  email_addresses: [{ id: 'email_1', email_address: OWNER, verification: { status: 'verified' } }] }));
const entry = { title: 'Lantern Keep', maker: 'Blue Fox Games', projectUrl: 'https://bluefox.itch.io/lantern-keep?utm_source=x',
  summary: 'Light lanterns to hold back the dark while you explore a small island.', aiUse: 'Claude wrote the code and I painted the art.',
  category: 'puzzle', stage: 'playable', platforms: ['Browser', 'Windows'], permission: true };
function guest(path, { body, key = 'ab'.repeat(32), ip } = {}) {
  const req = request(path, { method: body ? 'POST' : 'GET', body, ip }); req.headers.set('X-Feedback-Key', key); return req;
}
const read = async response => ({ status: response.status, body: await response.json() });

test('a submitted game stays private until an admin approves it, then passes the public catalogue checks', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token();
  await importCatalog(env.DB, fixtureCatalog());
  const send = async options => read(await worker.fetch(guest('/submissions', options), env));
  assert.deepEqual(await send({ body: entry }), { status: 201, body: { status: 'open' } });
  assert.equal((await send({ body: { ...entry, projectUrl: 'https://bluefox.itch.io/lantern-keep/' }, key: 'cd'.repeat(32) })).body.status, 'waiting');
  assert.deepEqual((await send({ body: { ...entry, projectUrl: 'https://maker.itch.io/puzzle' } })).body, { status: 'listed', gameId: 'g_abc12' });
  assert.equal((await catalog(env.DB)).games.length, 1);
  assert.equal((await worker.fetch(request('/admin/submissions'), env)).status, 401);

  const queue = (await read(await worker.fetch(request('/admin/submissions', { auth }), env))).body.entries;
  assert.equal(queue.length, 1); assert.equal(queue[0].aiUse, entry.aiUse);
  const decide = body => worker.fetch(request(`/admin/submissions/${queue[0].id}`, { method: 'PUT', auth, body }), env);
  const { status, body } = await read(await decide({ status: 'approved', note: '' }));
  assert.equal(status, 200); assert.ok(directGame(body.gameId));
  assert.equal((await decide({ status: 'approved', note: '' })).status, 404);

  const shown = validateCatalog(await catalog(env.DB)), game = shown.games.find(item => item.id === body.gameId);
  assert.equal(shown.games.length, 2); assert.equal(makerLabel(game), 'Blue Fox Games'); assert.equal(makerLabel(shown.games.find(item => item.id === 'g_abc12')), 'u/MakerName');
  assert.equal(game.projectUrl, entry.projectUrl); assert.match(game.posts[0].excerpt, /Claude wrote the code/);
  const mine = (await read(await worker.fetch(guest('/submissions/mine'), env))).body.entries;
  assert.deepEqual(mine.map(item => [item.status, item.gameId]), [['approved', body.gameId]]);
  assert.deepEqual((await read(await worker.fetch(guest('/submissions/mine', { key: 'ef'.repeat(32) }), env))).body.entries, []);
  env.DB.close();
});
test('rejected games are never listed and unfinished approvals can be repeated', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token();
  await importCatalog(env.DB, fixtureCatalog());
  await worker.fetch(guest('/submissions', { body: entry }), env);
  const { id } = env.DB.sql.prepare('SELECT id FROM game_submissions').get();
  const decide = body => worker.fetch(request(`/admin/submissions/${id}`, { method: 'PUT', auth, body }), env);
  assert.equal((await decide({ status: 'rejected', note: 'Not a game' })).status, 200);
  assert.equal((await catalog(env.DB)).games.length, 1);
  env.DB.sql.exec("UPDATE game_submissions SET status='open'");
  const first = await (await decide({ status: 'approved', note: '' })).json();
  env.DB.sql.exec("UPDATE game_submissions SET status='open'");
  assert.equal((await (await decide({ status: 'approved', note: '' })).json()).gameId, first.gameId);
  assert.equal((await catalog(env.DB)).games.length, 2);
  env.DB.close();
});
test('submissions refuse incomplete, unsafe or excessive input', async () => {
  const env = adminEnv(), worker = adminWorker();
  await importCatalog(env.DB, fixtureCatalog());
  for (const change of [{ permission: false }, { projectUrl: 'http://example.com/' }, { projectUrl: 'https://www.youtube.com/watch?v=1' }, { projectUrl: 'https://www.reddit.com/r/x/' },
    { maker: '<b>x</b>' }, { maker: 'u/someone' }, { platforms: [] }, { platforms: ['Toaster'] }, { category: 'nope' }, { stage: 'unknown' }, { summary: 'Short' }, { summary: ' '.repeat(60) }, { aiUse: '' }, { title: 5 }, { extra: 1 }])
    assert.equal((await worker.fetch(guest('/submissions', { body: { ...entry, ...change } }), env)).status, 400, JSON.stringify(change));
  assert.equal((await worker.fetch(request('/submissions', { method: 'POST', body: entry }), env)).status, 400);
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await worker.fetch(guest('/submissions', { body: { ...entry, projectUrl: `https://example.com/game-${i}` } }), env)).status);
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
  env.DB.close();
});
test('archive maintenance never asks Reddit archives about a submitted game', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token(), asked = [];
  await importCatalog(env.DB, fixtureCatalog());
  await worker.fetch(guest('/submissions', { body: entry }), env);
  const { id } = env.DB.sql.prepare('SELECT id FROM game_submissions').get();
  const { gameId } = await (await worker.fetch(request(`/admin/submissions/${id}`, { method: 'PUT', auth, body: { status: 'approved', note: '' } }), env)).json();
  const deps = { now: () => NOW, sleep: async () => {}, fetch: async url => { asked.push(String(url)); return Response.json({ data: [] }); } };
  await refreshSourceBatch(env.DB, deps);
  assert.equal(asked.length, 1); assert.match(asked[0], /ids=abc12$/);
  await refreshReferences(env.DB, gameId, deps); assert.equal(asked.length, 1);
  assert.equal(env.DB.sql.prepare('SELECT media_checked_at FROM source_posts WHERE game_id=?').get(gameId).media_checked_at !== null, true);
  const copy = { ...fixtureGame(), title: 'x' }; assert.equal(likelyRepost({ ...copy, id: gameId }, copy), false);
  env.DB.close();
});
