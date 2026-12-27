import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureEnv, fixtureWorker, fixtureCatalog, fixtureGame, request, token, NOW } from './helpers.mjs';
import { importCatalog, catalog } from '../src/store.mjs';
import { clientNetwork } from '../src/limits.mjs';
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
const openForm = env => env.DB.sql.prepare("INSERT INTO app_meta(key,value_json) VALUES('submissions','{\"open\":true}')").run();
const read = async response => ({ status: response.status, body: await response.json() });

test('a submitted game stays private until an admin approves it, then passes the public catalogue checks', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token();
  await importCatalog(env.DB, fixtureCatalog()); openForm(env);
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
  await importCatalog(env.DB, fixtureCatalog()); openForm(env);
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
  await importCatalog(env.DB, fixtureCatalog()); openForm(env);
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
  await importCatalog(env.DB, fixtureCatalog()); openForm(env);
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
test('a link is measured as it is stored, so every queued game can be read and decided', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token();
  await importCatalog(env.DB, fixtureCatalog()); openForm(env);
  const send = projectUrl => worker.fetch(guest('/submissions', { body: { ...entry, projectUrl } }), env);
  assert.equal((await send(`https://example.com/${'é'.repeat(1000)}`)).status, 400);
  assert.equal((await send(`https://example.com/?q=${'"'.repeat(1500)}`)).status, 400);
  const longest = `https://example.com/${'é'.repeat(338)}`;
  assert.equal(new URL(longest).href.length, 2048); assert.equal((await send(longest)).status, 201);
  const [row] = (await read(await worker.fetch(request('/admin/submissions', { auth }), env))).body.entries;
  assert.equal(row.projectUrl.length, 2048);
  assert.equal((await worker.fetch(request(`/admin/submissions/${row.id}`, { method: 'PUT', auth, body: { status: 'approved', note: '' } }), env)).status, 200);
  validateCatalog(await catalog(env.DB)); env.DB.close();
});
test('one IPv6 connection counts as one network, however many addresses it uses', async () => {
  assert.equal(clientNetwork('2001:db8:1:2::1'), clientNetwork('2001:0db8:0001:0002:ffff:aaaa:1:9'));
  assert.notEqual(clientNetwork('2001:db8:1:2::1'), clientNetwork('2001:db8:1:3::1'));
  assert.equal(clientNetwork('::1'), '0:0:0:0::/64'); assert.equal(clientNetwork('::ffff:192.0.2.7'), '192.0.2.7'); assert.equal(clientNetwork('192.0.2.7'), '192.0.2.7');
  for (const bad of [null, '', 'example.com', '1:2', ':::', 'a'.repeat(65)]) assert.equal(clientNetwork(bad), null, String(bad));
  const env = adminEnv(), worker = adminWorker(); await importCatalog(env.DB, fixtureCatalog()); openForm(env);
  const send = (i, ip) => worker.fetch(guest('/submissions', { ip, key: i.toString(16).padStart(64, '0'), body: { ...entry, projectUrl: `https://example.com/game-${i}` } }), env);
  const codes = []; for (let i = 0; i < 12; i++) codes.push((await send(i, `2001:db8:1:2::${i + 1}`)).status);
  assert.deepEqual(codes, [...Array(10).fill(201), 429, 429]);
  assert.equal((await send(20, '2001:db8:1:3::1')).status, 201); env.DB.close();
});
test('the queue stops at 200 waiting games and opens again once some are decided', async () => {
  const env = adminEnv(), worker = adminWorker(); await importCatalog(env.DB, fixtureCatalog()); openForm(env);
  const add = env.DB.sql.prepare("INSERT INTO game_submissions(id,title,maker,project_url,canonical_url,details_json,reporter_hash,created_at) VALUES(?,?,?,?,?,'{}','x','2026-10-10T12:00:00.000Z')");
  for (let i = 0; i < 200; i++) add.run(`s${i}`, 'Game', 'Maker', `https://example.com/${i}`, `https://example.com/${i}`);
  const full = await worker.fetch(guest('/submissions', { body: entry }), env); assert.equal(full.status, 429);
  env.DB.sql.exec("UPDATE game_submissions SET status='rejected' WHERE id='s0'");
  assert.equal((await worker.fetch(guest('/submissions', { body: entry }), env)).status, 201); env.DB.close();
});
test('the form is closed until an admin opens it, and closing it takes effect at once', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token(); await importCatalog(env.DB, fixtureCatalog());
  const send = () => worker.fetch(guest('/submissions', { body: entry }), env), reported = async () => (await read(await worker.fetch(request('/status'), env))).body.capabilities.submissions;
  const flip = (body, options = { auth }) => worker.fetch(request('/admin/submissions', { method: 'PUT', body, ...options }), env);
  assert.equal((await send()).status, 503); assert.equal(await reported(), false);
  assert.equal((await flip({ open: true }, {})).status, 401); assert.equal((await flip({ open: 'yes' })).status, 400); assert.equal((await send()).status, 503);
  const visitor = fixtureWorker(async () => Response.json({ id: 'user_b', primary_email_address_id: 'e', banned: false, locked: false,
    email_addresses: [{ id: 'e', email_address: 'visitor@example.com', verification: { status: 'verified' } }] }));
  const other = await token({ sub: 'user_b' });
  for (const options of [{ auth: other }, { auth: other, method: 'PUT', body: { open: true } }]) assert.equal((await visitor.fetch(request('/admin/submissions', options), env)).status, 403);
  assert.deepEqual(await read(await flip({ open: true })), { status: 200, body: { accepting: true } });
  assert.equal(await reported(), true); assert.equal((await send()).status, 201);
  await flip({ open: false }); assert.equal(await reported(), false); assert.equal((await send()).status, 503);
  const queue = (await read(await worker.fetch(request('/admin/submissions', { auth }), env))).body;
  assert.equal(queue.accepting, false); assert.equal(queue.entries.length, 1);
  assert.equal((await read(await worker.fetch(guest('/submissions/mine'), env))).body.entries.length, 1);
  assert.equal((await worker.fetch(request(`/admin/submissions/${queue.entries[0].id}`, { method: 'PUT', auth, body: { status: 'rejected', note: '' } }), env)).status, 200);
  env.DB.close();
});
test('a game is never public while its submission says rejected', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token(); await importCatalog(env.DB, fixtureCatalog()); openForm(env);
  await worker.fetch(guest('/submissions', { body: entry }), env);
  const { id } = env.DB.sql.prepare('SELECT id FROM game_submissions').get(), row = () => ({ ...env.DB.sql.prepare('SELECT status,game_id FROM game_submissions').get() });
  const decide = status => worker.fetch(request(`/admin/submissions/${id}`, { method: 'PUT', auth, body: { status, note: '' } }), env);
  // A rejection that arrives while an approval is publishing has to wait.
  const batch = env.DB.batch.bind(env.DB), prepare = env.DB.prepare.bind(env.DB); let during, failing = true;
  env.DB.batch = async list => { const result = await batch(list); during ??= (await decide('rejected')).status; return result; };
  // The approval then loses its last save.
  env.DB.prepare = sql => { if (failing && /^UPDATE game_submissions/.test(sql)) { failing = false; throw new Error('D1 outage'); } return prepare(sql); };
  assert.equal((await decide('approved')).status, 503); assert.equal(during, 503);
  env.DB.batch = batch; assert.deepEqual(row(), { status: 'open', game_id: null }); assert.equal((await catalog(env.DB)).games.length, 2);
  const refused = await read(await decide('rejected')); assert.equal(refused.status, 400); assert.match(refused.body.error.message, /already public/);
  const done = await read(await decide('approved')); assert.equal(done.status, 200); assert.deepEqual(row(), { status: 'approved', game_id: done.body.gameId });
  assert.equal((await catalog(env.DB)).games.length, 2); assert.equal(env.DB.sql.prepare("SELECT count(*) n FROM app_meta WHERE key='ingestion_lock'").get().n, 0);
  env.DB.close();
});
test('an interrupted approval whose game was removed can still be rejected', async () => {
  const env = adminEnv(), worker = adminWorker(), auth = await token(); await importCatalog(env.DB, fixtureCatalog()); openForm(env);
  await worker.fetch(guest('/submissions', { body: entry }), env);
  const { id } = env.DB.sql.prepare('SELECT id FROM game_submissions').get(), decide = status => worker.fetch(request(`/admin/submissions/${id}`, { method: 'PUT', auth, body: { status, note: '' } }), env);
  const { gameId } = await (await decide('approved')).json(); env.DB.sql.exec("UPDATE game_submissions SET status='open',game_id=NULL");
  assert.equal((await worker.fetch(request(`/admin/games/${gameId}/delete`, { method: 'POST', auth, body: { confirm: gameId, reason: 'Removed in a test' } }), env)).status, 200);
  assert.equal((await decide('approved')).status, 400); assert.equal((await decide('rejected')).status, 200); assert.equal((await catalog(env.DB)).games.length, 1); env.DB.close();
});
test('invisible characters are dropped, and text made only of them is refused', async () => {
  const env = adminEnv(), worker = adminWorker(); await importCatalog(env.DB, fixtureCatalog()); openForm(env);
  const send = change => worker.fetch(guest('/submissions', { body: { ...entry, ...change } }), env);
  for (const title of ['\u200b\u200b\u200b', '\u200d\u200d\u200d', '\u3164\u3164', '\u2800\u2800\u2800', '\ufeff\ufeff']) assert.equal((await send({ title })).status, 400, JSON.stringify(title));
  assert.equal((await send({ maker: '\u3164\u3164' })).status, 400);
  assert.equal((await send({ title: 'La\u202entern\uffff\u200b Keep\ufffe\u0007 👩\u200d🚀', summary: `${entry.summary}\ud800` })).status, 201);
  const row = env.DB.sql.prepare('SELECT title,details_json FROM game_submissions').get();
  assert.equal(row.title, 'Lantern Keep 👩\u200d🚀'); assert.equal(JSON.parse(row.details_json).summary, entry.summary);
  assert.equal((await send({ title: 'ランタン・キープ', projectUrl: 'https://example.com/jp' })).status, 201); env.DB.close();
});
