import { titleCard } from './title-card.js';

// Previous and next are an enhancement: the rail already scrolls by touch,
// trackpad and keyboard focus, so the buttons stay hidden until this runs.
export function bindRail(section) {
  const rail = section?.querySelector('.rail'), nav = section?.querySelector('.rail-nav');
  if (!rail || !nav) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = [...nav.querySelectorAll('button')];
  function sync() {
    const max = rail.scrollWidth - rail.clientWidth;
    nav.hidden = max <= 2;
    // aria-disabled keeps keyboard focus on a button that reached its end.
    for (const button of buttons) button.setAttribute('aria-disabled', String(button.dataset.rail < 0 ? rail.scrollLeft <= 2 : rail.scrollLeft >= max - 2));
  }
  nav.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) rail.scrollBy({ left: Number(button.dataset.rail) * rail.clientWidth * .8, behavior: reduced.matches ? 'auto' : 'smooth' });
  });
  rail.addEventListener('scroll', sync, { passive: true });
  new ResizeObserver(sync).observe(rail);
  sync();
}

// A preview that fails to load becomes the project's title card.
export function bindCardArt(root) {
  const swap = image => {
    const frame = image.closest('.card-art');
    if (frame) frame.innerHTML = titleCard({ id: frame.dataset.id, title: frame.dataset.title, category: frame.dataset.genre });
  };
  // Error events do not bubble.
  root.addEventListener('error', event => { if (event.target.matches?.('.card-art img')) swap(event.target); }, true);
  for (const image of root.querySelectorAll('.card-art img')) if (image.complete && !image.naturalWidth) swap(image);
}
