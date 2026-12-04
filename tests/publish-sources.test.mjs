import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildSite, fetchCatalog, liveSources } from '../scripts/build-site.mjs';
import { ApiUnavailable, retryingFetch, deployedSources, site } from '../scripts/publish-sources.mjs';
import { fixtureEnv, fixtureCatalog, fixtureGame, fixtureWorker } from '../worker/tests/helpers.mjs';
import { importCatalog } from '../worker/src/store.mjs';

const noWait = { wait: async () => {} };
const api = 'https://playtrace-api.neorgon.workers.dev/api/v1';

test('transient API failures are retried and the last answer is kept', async () => {
  let calls = 0;
  const flaky = retryingFetch(async () => ++calls < 3 ? new Response('', { status: 503 }) : Response.json({ ok: true }), noWait);
  assert.equal((await flaky(api + '/catalog')).status, 200); assert.equal(calls, 3);
  calls = 0;
  const missing = retryingFetch(async () => { calls++; return new Response('', { status: 404 }); }, noWait);
  assert.equal((await missing(api + '/catalog')).status, 404); assert.equal(calls, 1);
  const waits = [];
  const limited = retryingFetch(async () => new Response('', { status: 429, headers: { 'Retry-After': '9999' } }), { wait: async ms => waits.push(ms) });
  assert.equal((await limited(api + '/catalog')).status, 429); assert.deepEqual(waits, [120000, 120000]);
  const offline = retryingFetch(async () => { throw new TypeError('fetch failed'); }, noWait);
  await assert.rejects(offline(api + '/catalog'), ApiUnavailable);
});

test('an exhausted API is reported as unavailable, while invalid data still fails', async () => {
  await assert.rejects(fetchCatalog(async () => new Response('', { status: 503 })), error => error instanceof ApiUnavailable && error.status === 503);
  await assert.rejects(fetchCatalog(async () => new Response('', { status: 400 })), error => !(error instanceof ApiUnavailable));
});

test('the deployed data rebuilds the same site when the API is unavailable', async () => {
  const env = fixtureEnv(), worker = fixtureWorker();
  await importCatalog(env.DB, fixtureCatalog([fixtureGame('abc12'), fixtureGame('def34', 'OtherMaker')]));
  const live = await liveSources(async (url, options) => worker.fetch(new Request(url, options), env));
  const first = await mkdtemp(path.join(os.tmpdir(), 'playtrace-live-')), second = await mkdtemp(path.join(os.tmpdir(), 'playtrace-deployed-'));
  try {
    const built = await buildSite({ ...live, out: first });
    const served = async url => {
      assert.ok(url.startsWith(`${site}/data/`));
      try { return new Response(await readFile(path.join(first, new URL(url).pathname))); }
      catch { return new Response('', { status: 404 }); }
    };
    const deployed = await deployedSources(served);
    const rebuilt = await buildSite({ ...deployed, out: second });
    assert.equal(rebuilt.games, built.games); assert.equal(rebuilt.sitemapUrls, built.sitemapUrls);
    const read = (dir, file) => readFile(path.join(dir, 'data', file), 'utf8').then(JSON.parse);
    assert.equal((await read(second, 'public-catalog.json')).snapshotAt, (await read(first, 'public-catalog.json')).snapshotAt);
    assert.deepEqual(await read(second, 'community-insights.json'), await read(first, 'community-insights.json'));
  } finally { await rm(first, { recursive: true, force: true }); await rm(second, { recursive: true, force: true }); env.DB.close(); }
});

test('every retry gets a fresh timeout', async () => {
  const signals = [];
  const slow = retryingFetch(async (url, options) => { signals.push(options.signal); if (signals.length < 2) throw new DOMException('timed out', 'TimeoutError'); return Response.json({}); }, noWait);
  const spent = AbortSignal.abort();
  assert.equal((await slow(api + '/catalog', { signal: spent })).status, 200);
  assert.equal(signals.length, 2); assert.ok(signals.every(signal => signal !== spent && !signal.aborted));
});
