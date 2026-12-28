import test from 'node:test';
import assert from 'node:assert/strict';
import { traceLine } from '../js/trace-line.js';
import { titleCard } from '../js/title-card.js';

const game = dates => ({ posts: dates.map(createdAt => ({ createdAt })) });
const nodes = svg => [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(match => [Number(match[1]), Number(match[2])]);

test('a trace needs at least two dated posts', () => {
  assert.equal(traceLine(game(['2026-12-01T00:00:00Z'])), '');
  assert.match(traceLine(game(['2026-12-11T00:00:00Z', '2026-12-01T00:00:00Z'])), /aria-label="2 posts over 10 days"/);
});
test('posts climb in date order, stay inside the drawing and never overlap', () => {
  const sameDay = Array.from({ length: 5 }, (_, hour) => `2026-12-08T0${hour}:00:00Z`);
  for (const dates of [sameDay, [...sameDay, '2026-12-12T00:00:00Z'], ['2026-08-01T00:00:00Z', ...sameDay], Array(40).fill(sameDay[0])]) {
    const points = nodes(traceLine(game(dates), { width: 120, height: 22 }));
    assert.equal(points.length, dates.length);
    points.forEach(([x, y], index) => {
      assert.ok(x >= 5 && x <= 115 && y >= 5 && y <= 17);
      if (index) assert.ok(x > points[index - 1][0] && y < points[index - 1][1] + 0.01);
    });
  }
});
test('a title card escapes the project name', () => {
  assert.match(titleCard({ id: 'g_a', category: 'rpg', title: '<b>&' }), /data-genre="rpg"[\s\S]*&lt;b&gt;&amp;/);
});
test('a small trace is left out when all posts fall within a day', () => {
  const sameDay = game(['2026-12-08T01:00:00Z', '2026-12-08T09:00:00Z']);
  assert.equal(traceLine(sameDay, { minDays: 1 }), '');
  assert.match(traceLine(sameDay), /<svg/);
  assert.match(traceLine(game(['2026-12-08T01:00:00Z', '2026-12-10T01:00:00Z']), { minDays: 1 }), /<svg/);
});
test('title card lettering steps down for long names and long words', () => {
  const size = title => titleCard({ id: 'g_a', category: 'rpg', title }).match(/data-long(="2")?/)?.[0];
  assert.equal(size('Mars Genesis'), undefined);
  assert.equal(size('Memecombat'), 'data-long');
  assert.equal(size('A name that takes several more words'), 'data-long');
  assert.equal(size('word '.repeat(20)), 'data-long="2"');
});
