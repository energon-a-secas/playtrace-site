import { escHtml as e } from './utils.js';
import { projectPath } from './project-url.js';
import { dateLabel } from './collection.js';
import { titleCard } from './title-card.js';

// Preview art by project ID, from one small static file. Only the public page
// turns it on: its policy lists the image hosts, the admin page's does not.
let artUrl = '', art, watcher;
export function enableProjectArt(url = '/data/insight-art.json') { artUrl = url; }
const loadArt = () => art ||= fetch(artUrl).then(response => response.ok ? response.json() : {}).catch(() => ({}));
// A thumbnail starts as the project's title card. Art is only requested once a
// thumbnail scrolls into view, and a picture that fails leaves the card showing.
export function projectThumb(game) {
  return `<a class="insight-thumb" href="${projectPath(game)}" tabindex="-1" aria-hidden="true" data-art-id="${e(game.id)}">${titleCard({ id: game.id, title: game.title, category: game.category || 'other' })}</a>`;
}
export function hydrateArt(root) {
  if (!artUrl || !('IntersectionObserver' in globalThis)) return;
  watcher ||= new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      const thumb = entry.target; watcher.unobserve(thumb);
      loadArt().then(map => {
        const url = map[thumb.dataset.artId];
        if (typeof url !== 'string' || !/^https:\/\//.test(url) || !thumb.isConnected) return;
        const image = new Image(320, 200);
        image.alt = ''; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => image.remove());
        image.src = url; thumb.append(image);
      });
    }
  }, { rootMargin: '200px' });
  for (const thumb of root.querySelectorAll('.insight-thumb')) watcher.observe(thumb);
}

export function projectRows(games, { dimension, value } = {}) {
  return games.map(game => {
    const posts = [...(game.observations || [])].sort((a,b)=>b.at.localeCompare(a.at));
    const post = posts.find(p => dimension && (p[dimension] || []).includes(value)) || posts[0];
    const quote = post?.evidence?.find(item => item.kind === dimension && item.label === value);
    return `<li>${projectThumb(game)}<div><a class="insight-project-title" href="${projectPath(game)}">${e(game.title)}</a><p>${e(game.distribution || 'No linked platform')} · ${e(game.stage || 'Unspecified stage')}${post ? ` · ${e(dateLabel(post.at))}` : ''}</p>${quote ? `<blockquote>“${e(quote.text)}”</blockquote>` : ''}</div><div class="insight-project-actions"><a href="${projectPath(game)}">Check project</a>${post ? `<a href="${e(post.url)}" target="_blank" rel="noopener noreferrer">Read source ↗</a>` : ''}</div></li>`;
  }).join('');
}
export function renderProjectList(root, games, { title = 'Matching projects', dimension, value, focus = false } = {}) {
  let limit = 12;
  const paint = () => {
    root.hidden = false;
    root.innerHTML = `<div class="insight-result-heading"><h4 tabindex="-1">${e(title)}</h4><span>${games.length} ${games.length === 1 ? 'project' : 'projects'}</span></div><ul class="insight-project-list">${projectRows(games.slice(0,limit),{dimension,value}) || '<li>No matching projects. Try another filter.</li>'}</ul>${games.length > limit ? '<button class="btn btn--secondary" type="button" data-projects-more>Show more projects</button>' : ''}`;
    hydrateArt(root);
  };
  root.onclick = event => { if (event.target.closest('[data-projects-more]')) { limit += 12; paint(); root.querySelector('[data-projects-more]')?.focus({preventScroll:true}); } };
  paint(); if (focus) root.querySelector('h4').focus({preventScroll:true});
}

// One tooltip behavior for pointer, touch selection and keyboard chart controls.
export function bindChart(root, select) {
  if (root.dataset.chartBound) return;
  root.dataset.chartBound = 'true';
  const show = event => {
    const target = event.target.closest?.('[data-chart-value]');
    const tip = root.querySelector('[data-chart-tooltip]');
    if (!target || !tip) return;
    tip.textContent = target.dataset.chartLabel; tip.hidden = false;
  };
  root.addEventListener('pointerover', show); root.addEventListener('focusin', show);
  const hide = () => { const tip=root.querySelector('[data-chart-tooltip]'); if(tip)tip.hidden=true; };
  root.addEventListener('pointerleave', hide); root.addEventListener('focusout', event => { if(!root.contains(event.relatedTarget))hide(); });
  root.addEventListener('keydown', event => {
    if(event.key === 'Escape')hide();
    if(['Enter',' '].includes(event.key) && event.target.matches('[data-chart-value]:not(button)')) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent('click',{bubbles:true})); }
  });
  root.addEventListener('click', event => {
    const target = event.target.closest?.('[data-chart-value]');
    if(target){show(event);select(target.dataset.chartValue,target);}
  });
}
