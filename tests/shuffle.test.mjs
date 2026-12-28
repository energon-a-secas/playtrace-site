import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from '../scripts/build-site.mjs';
import { openNow, shortSummary, shuffleEntry, shufflePool } from '../scripts/shuffle-pool.mjs';
import { validateCatalog } from '../js/collection.js';
import { createDeck } from '../js/shuffle-deck.js';
import { fixtureCatalog, fixtureGame } from '../worker/tests/helpers.mjs';

const game = (id, change = {}) => {
  const value = fixtureGame(), old = value.posts[0];
  value.id = `g_${id}`; value.posts = [{ ...old, id, url: old.url.replace(old.id, id) }]; value.preview = { ...value.preview, sourceUrl: value.posts[0].url };
  return { ...value, stage: 'playable', platforms: ['Browser'], projectUrl: 'https://example.com/play', ...change };
};

test('the shuffle deals only games that can be opened now', () => {
  assert.equal(openNow(game('abc10')), true);
  assert.equal(openNow(game('abc10', { stage: 'released' })), true);
  for (const stage of ['unknown', 'concept', 'prototype']) assert.equal(openNow(game('abc10', { stage })), false);
  assert.equal(openNow(game('abc10', { projectUrl: null })), false);
  assert.equal(openNow(game('abc10', { availability: { status: 'broken', projectUrl: 'https://example.com/play' } })), false);
  assert.equal(openNow(game('abc10', { availability: { status: 'reachable', projectUrl: 'https://example.com/play', finalUrl: 'https://www.hugedomains.com/domain_profile.cfm?d=example.com' } })), false);
  assert.equal(openNow(game('abc10', { availability: { status: 'blocked', projectUrl: 'https://example.com/play' } })), true);
  assert.equal(openNow(game('abc10', { projectUrl: 'https://github.com/maker/game' })), false);
  assert.equal(openNow(game('abc10', { distribution: { id: 'github', label: 'GitHub', kind: 'repository', url: 'https://github.com/maker/game' } })), false);
  assert.equal(openNow(game('abc10', { projectUrl: 'https://www.swisstransfer.com/d/abc' })), false);
  assert.equal(openNow(game('abc10', { projectUrl: 'https://maker.github.io/game/' })), true);
});

test('a shuffle entry keeps only what the page shows', () => {
  const source = game('abc10', { title: 'Tide <b>Pool</b>', category: 'puzzle', summary: `${'A calm puzzle about tides and the things they leave behind. '.repeat(6)}`.trim() });
  source.posts = [{ ...source.posts[0], createdAt: '2026-03-02T10:00:00.000Z' }, { ...source.posts[0], id: 'abc11', createdAt: '2026-01-05T09:30:00.000Z' }];
  source.firstSeenAt = '2026-01-05T09:30:00.000Z'; source.updatedAt = '2026-03-02T10:00:00.000Z';
  const entry = shuffleEntry(source);
  assert.deepEqual(Object.keys(entry).sort(), ['art', 'browser', 'first', 'genre', 'id', 'label', 'latest', 'maker', 'play', 'posts', 'summary', 'title'].filter(key => key !== 'art' || entry.art));
  assert.equal(entry.title, 'Tide <b>Pool</b>'); assert.equal(entry.maker, `u/${source.author.name}`); assert.equal(entry.genre, 'puzzle');
  assert.equal(entry.play, 'https://example.com/play'); assert.equal(entry.label, 'Play it'); assert.equal(entry.browser, 1);
  assert.equal(entry.first, '2026-01-05'); assert.equal(entry.latest, '2026-03-02');
  assert.deepEqual(entry.posts, ['2026-01-05T09:30:00Z', '2026-03-02T10:00:00Z']);
  assert.ok(entry.summary.length <= 171); assert.match(entry.summary, /…$/); assert.doesNotMatch(entry.summary, /\s…$/);
  const single = shuffleEntry(game('abc12', { platforms: ['Windows'], summary: 'Short and complete.' }));
  assert.equal('posts' in single, false); assert.equal('browser' in single, false); assert.equal(single.summary, 'Short and complete.'); assert.equal(single.label, 'View game');
  const bare = game('abc13'); bare.summary = `Source post by u/${bare.author.name}: Look at my game`;
  assert.equal(shortSummary(bare), ''); assert.equal('summary' in shuffleEntry(bare), false);
});

test('the published shuffle file lists the open games and only their genres', async () => {
  const out = await mkdtemp(path.join(os.tmpdir(), 'playtrace-shuffle-'));
  try {
    const list = [game('abc12', { category: 'puzzle' }), game('abc10', { category: 'rpg' }), game('abc11', { category: 'action', stage: 'concept' })];
    const catalog = fixtureCatalog(list);
    await buildSite({ catalog, out });
    const data = JSON.parse(await readFile(path.join(out, 'data/shuffle.json'), 'utf8'));
    assert.deepEqual(data, JSON.parse(JSON.stringify(shufflePool(validateCatalog(catalog)))));
    assert.deepEqual(data.games.map(entry => entry.id), ['g_abc10', 'g_abc12']);
    assert.deepEqual(Object.keys(data.genres).sort(), ['puzzle', 'rpg']);
    const page = await readFile(path.join(out, 'shuffle/index.html'), 'utf8');
    assert.match(page, /rel="canonical" href="https:\/\/playtrace.neorgon.com\/shuffle\/"/); assert.match(page, /src="\/js\/shuffle\.js\?v=/);
    assert.match(await readFile(path.join(out, 'sitemap.xml'), 'utf8'), /playtrace\.neorgon\.com\/shuffle\/</);
  } finally { await rm(out, { recursive: true, force: true }); }
});

test('the deck shows every matching game before any comes round again', () => {
  const games = Array.from({ length: 7 }, (_, index) => ({ id: `g_deck${index}`, genre: index % 2 ? 'rpg' : 'puzzle', ...(index < 4 ? { browser: 1 } : {}) }));
  let step = 0; const random = () => (step++ * 0.37) % 1;
  const deck = createDeck(games, { random });
  const round = Array.from({ length: 7 }, () => deck.next({}).id);
  assert.equal(new Set(round).size, 7);
  const again = Array.from({ length: 6 }, () => deck.next({}).id);
  assert.notEqual(again[0], round[6]); assert.equal(new Set(again).size, 6); assert.ok(!again.includes(round[6]));

  const filtered = createDeck(games, { random });
  const rpgs = Array.from({ length: 3 }, () => filtered.next({ genre: 'rpg' }));
  assert.ok(rpgs.every(item => item.genre === 'rpg')); assert.equal(new Set(rpgs).size, 3);
  assert.equal(filtered.next({ genre: 'horror' }), null);
  assert.deepEqual(filtered.matching({ genre: 'rpg', browser: true }).map(item => item.id), ['g_deck1', 'g_deck3']);
  assert.equal(filtered.current, rpgs[2]);
});

test('the deck retraces its steps, keeps a promised next game and skips games seen earlier', () => {
  const games = Array.from({ length: 5 }, (_, index) => ({ id: `g_deck${index}`, genre: 'puzzle' }));
  const deck = createDeck(games, { random: () => 0, seen: ['g_deck0', 'g_gone99'] });
  assert.equal(deck.hasPrevious, false); assert.equal(deck.previous(), null);
  const first = deck.next({}); assert.equal(first.id, 'g_deck1');
  const promised = deck.peek({}); assert.equal(deck.current, first); assert.equal(deck.next({}), promised);
  assert.equal(deck.previous(), first); assert.equal(deck.peek({}), promised); assert.equal(deck.next({}), promised);
  assert.equal(deck.show('g_deck4').id, 'g_deck4'); assert.equal(deck.index, 2); assert.equal(deck.show('g_nope00'), null);
  assert.equal(deck.show(promised.id), promised); assert.equal(deck.index, 1);
  assert.equal(deck.next({}).id, 'g_deck4');
  assert.equal(deck.next({}).id, 'g_deck3'); assert.deepEqual(deck.seen().sort(), games.map(item => item.id));
  const only = createDeck([games[0]]); assert.equal(only.next({}).id, 'g_deck0'); assert.equal(only.next({}).id, 'g_deck0');
});
