import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateCatalog, selectGames, defaults } from '../js/collection.js';
import { compactCatalog, expandCatalog, sameProject, searchText } from '../js/catalog-compact.js';

const seed = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const full = () => validateCatalog(structuredClone(seed));
const index = () => validateCatalog(expandCatalog(JSON.parse(JSON.stringify(compactCatalog(full())))));

test('the browse index drops post text and media but restores a valid catalogue', () => {
  const sent = compactCatalog(full()), saved = JSON.stringify(sent), result = index();
  assert.ok(full().games.some(game => game.posts.some(post => post.excerpt && post.assets?.length)));
  assert.ok(sent.games.every(game => game.posts.every(post => !('excerpt' in post) && !('assets' in post))));
  assert.ok(saved.length < JSON.stringify(full()).length * .75);
  assert.equal(result.games.length, seed.games.length); assert.equal(result.compact, undefined);
  assert.ok(result.games.every(game => game.partial && game.posts.every(post => post.author === game.author.name)));
});

test('store and listing details are restored empty in the shape the validator requires', () => {
  const value = full(), [game] = value.games, checkedAt = '2026-12-01T00:00:00.000Z';
  game.projectUrl = 'https://maker.itch.io/game';
  game.availability = { metadataVersion: 2, provider: 'itch', projectUrl: game.projectUrl, sourceUrl: game.projectUrl, status: 'reachable', checkedAt, storeCheckedAt: checkedAt,
    title: 'Game', description: 'Long listing text', playable: true, browser: true, downloadable: false, purchaseOffered: false, platforms: ['Browser'], genres: ['Puzzle'], tags: [], engines: [], inputs: [], languages: [], aiDisclosure: [],
    releaseStatus: null, screenshots: ['https://img.itch.zone/a.png'], provenance: { title: 'og:title' }, image: 'https://img.itch.zone/b.png' };
  const sent = JSON.stringify(compactCatalog(validateCatalog(value)));
  assert.doesNotMatch(sent, /Long listing text|img\.itch\.zone/);
  const [restored] = validateCatalog(expandCatalog(JSON.parse(sent))).games;
  assert.equal(restored.availability.playable, true); assert.deepEqual(restored.availability.screenshots, []);
});

test('search, filters and sorting give the same results from the index as from the full catalogue', () => {
  const a = full(), b = index(), texts = searchText(a), ids = (catalog, change) => selectGames(catalog.games, { ...defaults, follows: [], catalog, ...change }).map(game => game.id);
  const last = text => text.match(/[\p{L}\p{N}]+/gu).at(-1);
  assert.ok(Object.keys(texts).length);
  for (const game of b.games) if (texts[game.id]) game.summary = texts[game.id];
  for (const change of [{}, ...Object.values(texts).slice(0, 5).map(text => ({ query: last(text) })), { query: 'puzzle' }, { query: 'rogue like' }, { query: 'browser' }, { stage: 'playable' }, { platform: 'itch' }, { category: 'action' }, { sort: 'updates' }, { sort: 'name' }, { sort: 'oldest' }, { sort: 'reddit' }]) {
    assert.deepEqual(ids(b, change), ids(a, change), JSON.stringify(change));
  }
});

test('a completed project is only different from its index entry when the project changed', () => {
  const [game] = full().games, [entry] = index().games;
  assert.equal(sameProject(game, entry), true);
  assert.equal(sameProject(game, { ...entry, title: 'Renamed' }), false);
  assert.equal(sameProject(game, { ...game, posts: game.posts.map(post => ({ ...post, excerpt: 'Edited' })) }), false);
});

test('full catalogues pass through, and an unknown index version is refused', () => {
  const value = full(); assert.equal(expandCatalog(value), value);
  assert.throws(() => expandCatalog({ ...value, compact: 99 }), /Unsupported/);
});

test('the full descriptions are fetched once per collection, only for index entries, and retried after a failure', async () => {
  const { loadSearchText } = await import('../js/search-text.js'), original = globalThis.fetch;
  const texts = searchText(full()), games = index().games, id = Object.keys(texts)[0];
  let calls = 0, ok = false;
  globalThis.fetch = async () => { calls++; return ok ? Response.json(texts) : new Response('', { status: 503 }); };
  try {
    assert.equal(await loadSearchText(full().games), false); assert.equal(calls, 0);
    await assert.rejects(loadSearchText(games)); ok = true;
    assert.ok(games.find(game => game.id === id).summary.endsWith('…'));
    assert.equal(await loadSearchText(games), true); assert.equal(games.find(game => game.id === id).summary, texts[id]);
    assert.equal(await loadSearchText(games), false); assert.equal(calls, 2);
  } finally { globalThis.fetch = original; }
});
