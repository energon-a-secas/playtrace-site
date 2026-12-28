import { escHtml as e } from './utils.js';

const day = 86400000;
// Draws a project's source posts along time: each post steps the line up, the
// way the site's stripes climb. Empty for a single post, which has no history,
// and for a history shorter than minDays, too short to read at a small size.
export function traceLine(game, { width = 240, height = 22, minDays = 0 } = {}) {
  const times = game.posts.map(post => Date.parse(post.createdAt)).filter(Number.isFinite).sort((a, b) => a - b);
  if (times.length < 2 || times.at(-1) - times[0] < minDays * day) return '';
  const inset = 5, first = times[0], span = Math.max(times.at(-1) - first, day);
  const rise = (height - inset * 2) / (times.length - 1);
  // Posts from one day would stack into a blob, so neighbours keep a small gap.
  const gap = Math.min(11, (width - inset * 2) / (times.length - 1));
  const across = times.map(time => inset + (time - first) / span * (width - inset * 2));
  for (let index = 1; index < across.length; index++) across[index] = Math.max(across[index], across[index - 1] + gap);
  for (let index = across.length - 1, limit = width - inset; index >= 0; index--, limit -= gap) across[index] = Math.min(across[index], limit);
  const points = across.map((x, index) => [x, height - inset - index * rise]);
  const path = points.map(([x, y], index) => {
    if (!index) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [fromX] = points[index - 1], bend = Math.max(fromX, x - rise);
    return `H${bend.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');
  const days = Math.round((times.at(-1) - first) / day);
  const label = `${times.length} posts over ${days < 1 ? 'one day' : `${days} ${days === 1 ? 'day' : 'days'}`}`;
  return `<svg class="trace" viewBox="0 0 ${width} ${height}" role="img" aria-label="${e(label)}"><path d="${path}"/>${points.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`).join('')}</svg>`;
}
