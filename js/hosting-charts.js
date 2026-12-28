import { destinationHost } from './link-health.js';
import { escHtml as e } from './utils.js';
import { rankedBars } from './insight-bars.js';

// Browser is a delivery format, not evidence of desktop or mobile support.
export function deviceGroups(game) {
  const platforms = new Set((game.platforms || []).map(p => p.toLowerCase()));
  return {
    desktop: ['windows','macos','linux','pc','desktop'].some(p => platforms.has(p)),
    mobile: ['mobile','android','ios'].some(p => platforms.has(p)),
  };
}
export function hostingSlices(games, device) {
  const selected = games.filter(g => deviceGroups(g)[device]), counts = new Map();
  for (const game of selected) {
    const label = destinationHost(game.projectUrl)?.label || 'No listed destination';
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  const rows = [...counts].map(([label,count]) => ({label,count,labels:[label]})).sort((a,b) => b.count-a.count || a.label.localeCompare(b.label));
  if (rows.length > 6) rows.splice(5, rows.length-5, {label:'Other destinations',count:rows.slice(5).reduce((sum,r) => sum+r.count,0),labels:rows.slice(5).map(r=>r.label)});
  return { total:selected.length, rows };
}
export function hostingSliceGames(games,device,label) {
  const row=hostingSlices(games,device).rows.find(row=>row.label===label);
  return row ? games.filter(game=>deviceGroups(game)[device]&&row.labels.includes(destinationHost(game.projectUrl)?.label||'No listed destination')) : [];
}
// Two ranked lists on one vocabulary: the reader compares destinations within a
// device group and across the two. One hue; a missing link stays grey.
export function hostingCharts(games) {
  // Both lists share one scale of shares, so equal bars mean equal shares of each group.
  const top = Math.max(0, ...['desktop','mobile'].flatMap(device => { const {total,rows} = hostingSlices(games,device); return rows.map(row => row.count/total); }));
  const figures = ['desktop','mobile'].map(device => {
    const {total,rows} = hostingSlices(games,device), title=device==='desktop'?'Desktop':'Mobile';
    return `<figure class="hosting-split"><figcaption><h4>${title}</h4><p>${total} projects with stated ${device} support</p></figcaption>${total?rankedBars(rows,total,{max:total*top,attrs:row=>`data-chart-value="${e(row.label)}" data-device="${device}"`,muted:row=>row.label==='No listed destination'}):'<p>No device evidence yet.</p>'}</figure>`;
  }).join('');
  const unknown=games.filter(g => !deviceGroups(g).desktop&&!deviceGroups(g).mobile).length;
  const both=games.filter(g => deviceGroups(g).desktop&&deviceGroups(g).mobile).length;
  return `<div class="hosting-splits">${figures}</div><p class="insight-method">Each chart counts one listed destination per project, including missing links. A bar’s length is its share of that device group, on one scale for both charts. ${both} projects support both device groups and appear in both. ${unknown} projects have neither device group specified and are outside these charts. Browser-only labels do not establish device compatibility. These are catalogue labels, not tested support.</p>`;
}
