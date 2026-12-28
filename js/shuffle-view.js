import { escHtml as e } from './utils.js';
import { traceLine } from './trace-line.js';
import { projectPath } from './project-url.js';

const date = value => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const nameSize = title => title.length <= 12 ? 'short' : title.length <= 26 ? 'medium' : title.length <= 52 ? 'long' : 'longest';
// Art is never stretched past this, so a small preview stays sharp.
const UPSCALE = 1.5;

export const genreLabel = (game, genres) => game.genre === 'other' ? '' : genres[game.genre] || '';
export const projectHref = game => projectPath(game.id);
export const announcement = (game, genres) => [`${game.title} by ${game.maker}`, genreLabel(game, genres), game.browser ? 'plays in the browser' : ''].filter(Boolean).join(', ') + '.';

export function sceneMarkup(game, genres) {
  const facts = [genreLabel(game, genres), game.browser ? 'Plays in the browser' : ''].filter(Boolean);
  const trace = game.posts ? traceLine({ posts: game.posts.map(createdAt => ({ createdAt })) }) : '';
  const dates = game.first === game.latest ? `Shared ${date(game.first)}` : `First shared ${date(game.first)}, latest update ${date(game.latest)}`;
  return `<div class="shuffle-scene__art">${game.art ? `<img src="${e(game.art)}" alt="" decoding="async" fetchpriority="high" referrerpolicy="no-referrer" draggable="false">` : ''}</div>
    <div class="shuffle-scene__plate">
      <h2 class="shuffle-scene__name pt-wide" data-size="${nameSize(game.title)}">${e(game.title)}</h2>
      <p class="shuffle-scene__maker"><b>${e(game.maker)}</b>${facts.map(fact => `<span>${e(fact)}</span>`).join('')}</p>
      ${game.summary ? `<p class="shuffle-scene__summary">${e(game.summary)}</p>` : ''}
      <div class="shuffle-scene__history">${trace}<p>${e(dates)}</p></div>
    </div>`;
}
export function createScene(game, genres) {
  const scene = document.createElement('article');
  scene.className = 'shuffle-scene';
  scene.dataset.genre = game.genre;
  scene.dataset.game = game.id;
  scene.dataset.art = game.art ? 'pending' : 'none';
  scene.innerHTML = sceneMarkup(game, genres);
  const image = scene.querySelector('img');
  if (image) {
    image.addEventListener('load', () => fitArt(scene));
    image.addEventListener('error', () => { image.remove(); scene.dataset.art = 'none'; });
  }
  return scene;
}
// Fills the frame only when the picture is large enough and keeps most of
// itself; otherwise it sits at a size it can carry, on the genre's colour.
export function fitArt(scene) {
  const frame = scene.querySelector('.shuffle-scene__art'), image = frame?.querySelector('img');
  if (!image?.naturalWidth || !frame.clientWidth || !frame.clientHeight) return;
  const { naturalWidth: w, naturalHeight: h } = image;
  // An icon-sized picture is not a preview; the title card serves the game better.
  if (w < 200 || h < 120) { image.remove(); scene.dataset.art = 'none'; return; }
  if (scene.dataset.art === 'none') scene.dataset.art = 'pending';
  const { clientWidth: fw, clientHeight: fh } = frame;
  const kept = Math.min((fw / fh) / (w / h), (w / h) / (fw / fh));
  if (Math.max(fw / w, fh / h) <= UPSCALE && kept >= 0.6) { scene.dataset.art = 'cover'; return; }
  const style = getComputedStyle(frame), room = name => parseFloat(style.getPropertyValue(name)) || 0;
  const scale = Math.min(UPSCALE, (fw - room('padding-left') - room('padding-right')) / w, (fh - room('padding-top') - room('padding-bottom')) / h);
  image.style.width = `${Math.round(w * scale)}px`;
  image.style.height = `${Math.round(h * scale)}px`;
  scene.dataset.art = 'contain';
}
