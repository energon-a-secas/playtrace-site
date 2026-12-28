import { titleCard } from './title-card.js';

// The prerendered pages: a preview that fails to load becomes the project's
// title card. A directory thumbnail is too small for lettering and keeps its colour.
const art = '.landing-card__art img, .game-page-related__art img, .directory-thumb img';
function swap(image) {
  const frame = image.parentElement, item = image.closest('li');
  const title = item.querySelector('h2, strong')?.textContent, id = item.querySelector('a').pathname.split('/')[2];
  image.remove();
  if (title && !frame.matches('.directory-thumb')) frame.insertAdjacentHTML('beforeend', titleCard({ id, title, category: frame.closest('[data-genre]').dataset.genre }));
}
// Error events do not bubble, and an early failure can come before this runs.
document.addEventListener('error', event => { if (event.target.matches?.(art)) swap(event.target); }, true);
for (const image of document.querySelectorAll(art)) if (image.complete && !image.naturalWidth) swap(image);
