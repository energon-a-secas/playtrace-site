import { escHtml as e } from './utils.js';

const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// '2026-03' or '2026-Q1' as words. `short` drops the year.
export function periodLabel(period, short = false) {
  const name = period.includes('Q') ? period.slice(5) : months[Number(period.slice(5)) - 1];
  return short ? name : `${name} ${period.slice(0, 4)}`;
}
// Round steps so the axis reads 0 / 10 / 20, never 0 / 8.75 / 17.5.
function axis(max, whole) {
  const raw = max / 4, power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(whole ? 1 : 0, (whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map(m => m * power).find(size => size >= raw));
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}
const pct = (a, b) => b ? `${(a / b * 100).toFixed(1)}%` : 'No sample';

// One series of columns from a zero baseline. Only the highest and the latest
// period carry a printed value; the axis, the tooltip and the table below hold
// the rest. `partial` names the period that is still being collected.
export function trendChart(rows, { share = false, title, grain = 'month', genre = '', partial = '', selected = '' } = {}) {
  const values = rows.map(row => share ? (row.total ? row.count / row.total * 100 : 0) : row.count);
  const ticks = axis(Math.max(share ? 1 : 4, ...values), !share), top = ticks.at(-1);
  const width = 960, height = 400, left = 56, right = 24, head = 44, foot = 48, plot = height - head - foot;
  const step = (width - left - right) / Math.max(1, rows.length), bar = Math.max(2, Math.min(24, step * .62));
  const y = value => height - foot - value / top * plot, show = value => share ? `${value.toFixed(1)}%` : String(value);
  const peak = values.indexOf(Math.max(...values)), last = rows.length - 1, every = Math.max(1, Math.ceil(rows.length / 12));
  const grid = ticks.map(tick => `<line class="chart-line" x1="${left}" y1="${y(tick)}" x2="${width - right}" y2="${y(tick)}"/><text class="chart-tick" x="${left - 10}" y="${y(tick) + 4}" text-anchor="end">${share ? `${tick}%` : tick}</text>`).join('');
  let year = '';
  const columns = rows.map((row, i) => {
    const ticked = i % every === 0 || i === last && (last % every) >= every / 2, sameYear = ticked && row.period.slice(0, 4) === year;
    if (ticked) year = row.period.slice(0, 4);
    const x = left + i * step, mid = x + step / 2, value = values[i], name = periodLabel(row.period), open = row.period === partial;
    const detail = `${name}: ${row.count} of ${row.total} projects (${pct(row.count, row.total)})${open ? ', period still being collected' : ''}`;
    const labelled = values[peak] > 0 && (i === peak || i === last);
    // A flat top on a column shorter than its corner radius.
    const r = Math.min(4, bar / 2, Math.max(0, height - foot - y(value))), bx = mid - bar / 2, by = y(value), base = height - foot;
    return `<g class="chart-col${open ? ' is-partial' : ''}" role="button" tabindex="0" aria-pressed="${row.period === selected}" data-chart-value="${row.period}" data-chart-label="${e(detail)}. Select to inspect sources." aria-label="${e(detail)}. Show sources."><title>${e(detail)}; ${row.unknown} unknown</title><rect class="chart-hit" x="${x}" y="${head - 20}" width="${step}" height="${plot + 20}"/>${value > 0 ? `<path class="chart-bar" d="M${bx} ${base}V${by + r}Q${bx} ${by} ${bx + r} ${by}H${bx + bar - r}Q${bx + bar} ${by} ${bx + bar} ${by + r}V${base}Z"/>` : ''}${labelled ? `<text class="chart-label" x="${mid}" y="${by - 8}" text-anchor="middle">${show(value)}</text>` : ''}</g>${ticked ? `<text class="chart-tick" x="${mid}" y="${height - foot + 22}" text-anchor="middle">${periodLabel(row.period, sameYear)}</text>` : ''}`;
  }).join('');
  const notes = [values[peak] > 0 ? `Highest: ${periodLabel(rows[peak].period)}, ${rows[peak].count} of ${rows[peak].total} projects.` : '', rows.some(row => row.period === partial) ? `The lighter column is ${periodLabel(partial)}, still being collected.` : '', share ? 'A share from a few projects swings widely; each column’s tooltip and the table give its denominator.' : ''].filter(Boolean).join(' ');
  return `<div class="insight-chart-scroll"><svg viewBox="0 0 ${width} ${height}"${genre ? ` data-genre="${e(genre)}"` : ''} role="group" aria-label="${e(title)} by ${grain}. Values available in the table below."><text class="chart-axis-title" x="${left}" y="18">${share ? 'Share of all observed projects in each period' : 'Projects in each period'}</text>${grid}${columns}</svg></div><p class="chart-tooltip" data-chart-tooltip role="tooltip" hidden></p><figcaption><strong>${e(title)}</strong> · ${share ? 'share of all observed projects in that period' : 'project count'} · empty periods mean no observed entries. ${notes}</figcaption>`;
}
