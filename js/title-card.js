import { escHtml as e } from './utils.js';

// The cut only varies the stripes, so a page of title cards does not repeat.
const cut = id => [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7) % 4;

// Stands in for a missing preview: the project's name on its genre's colour.
// The name repeats a nearby heading, so assistive technology skips it.
export function titleCard(game) {
  return `<span class="title-card" data-genre="${e(game.category)}" data-cut="${cut(game.id)}"${game.title.length > 26 ? ' data-long' : ''} aria-hidden="true"><span class="title-card__name">${e(game.title)}</span></span>`;
}
