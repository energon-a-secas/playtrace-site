import { escHtml as e } from './utils.js';

const n = value => Number(value).toLocaleString();
// Ranked bars from one baseline, longest row first. Every row prints its count
// and share, so the list is its own table and colour never carries a value.
// `attrs` turns a row into a button; `genre` and `muted` only choose the fill.
// `max` is the count a full-width bar stands for, when lists share a scale.
export function rankedBars(rows, total, { name = row => row.label, attrs, genre, muted = () => false, fold = 0, unit = 'projects', max = Math.max(1, ...rows.map(row => row.count)) } = {}) {
  const item = row => {
    const label = name(row), share = total ? `${(row.count / total * 100).toFixed(1)}%` : 'No sample';
    const body = `<span class="bar-row__name">${e(label)}</span><span class="bar-row__value">${n(row.count)} <small>${share}</small></span><span class="bar-row__track" aria-hidden="true"><span class="bar-row__bar" style="--v:${(row.count / max * 100).toFixed(2)}%"></span></span>`;
    const detail = `${label}: ${row.count} of ${total} ${unit} (${share}). Show projects.`;
    return `<li${genre ? ` data-genre="${e(genre(row))}"` : ''}${muted(row) ? ' data-muted' : ''}>${attrs ? `<button type="button" class="bar-row" ${attrs(row)} data-chart-label="${e(detail)}" aria-label="${e(detail)}">${body}</button>` : `<div class="bar-row">${body}</div>`}</li>`;
  };
  const list = items => `<ul class="bar-list">${items.map(item).join('')}</ul>`;
  return fold && rows.length > fold ? list(rows.slice(0, fold)) + `<details class="bar-list-more"><summary>Show ${rows.length - fold} more</summary>${list(rows.slice(fold))}</details>` : list(rows);
}
