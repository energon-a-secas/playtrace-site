import { $ } from './utils.js';
import { favorites } from './favorites.js';
import { createDeck } from './shuffle-deck.js';
import { announcement, createScene, fitArt, projectHref } from './shuffle-view.js';
import { finishWipe, wipe } from './shuffle-wipe.js';

const SEEN = 'playtrace.shuffle.seen';
const main = $('main'), stage = $('shuffleStage'), message = $('shuffleMessage');
const validId = value => /^g_[a-z0-9]{5,12}$/.test(value || '');
let deck = null, genres = {}, scene = null;

const filter = () => ({ genre: $('shuffleGenre').value, browser: $('shuffleBrowser').checked });
function remembered() { try { const value = JSON.parse(sessionStorage.getItem(SEEN)); return Array.isArray(value) ? value.filter(validId) : []; } catch { return []; } }
function remember() { try { sessionStorage.setItem(SEEN, JSON.stringify(deck.seen())); } catch { /* The round then restarts with the next visit. */ } }

function address(game, push) {
  const url = new URL(location.href), { genre, browser } = filter();
  url.search = '';
  if (game) url.searchParams.set('game', game.id);
  if (genre) url.searchParams.set('genre', genre);
  if (browser) url.searchParams.set('browser', '1');
  // Browsers cap how fast history may grow; a refused entry must not stop the shuffle.
  try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { try { history.replaceState(null, '', url); } catch { /* The game still changes. */ } }
}
function link(element, href) {
  if (href) { element.href = href; element.removeAttribute('aria-disabled'); }
  else { element.removeAttribute('href'); element.setAttribute('aria-disabled', 'true'); }
}
function paintSaved() {
  const game = deck?.current, saved = Boolean(game) && favorites.ids(null).includes(game.id);
  $('shuffleSave').setAttribute('aria-pressed', String(saved));
  $('shuffleSaveLabel').textContent = saved ? 'Saved' : 'Save to favorites';
}
function panel(game) {
  const play = $('shufflePlay'), safe = game && /^https:\/\//.test(game.play);
  link(play, safe ? game.play : '');
  $('shufflePlayLabel').textContent = game ? game.label : 'Play';
  if (game) { play.setAttribute('aria-label', `${game.label}: ${game.title} (opens in a new tab)`); play.dataset.gameOutbound = game.id; }
  else { play.removeAttribute('aria-label'); delete play.dataset.gameOutbound; }
  link($('shuffleProject'), game ? projectHref(game) : '');
  $('shuffleSave').disabled = !game;
  $('shuffleNext').disabled = !deck || deck.matching(filter()).length < (game ? 2 : 1);
  $('shufflePrevious').disabled = !deck?.hasPrevious;
  paintSaved();
}
function say(text) { $('shuffleStatus').textContent = text; }
function notice(html) { const bar = $('shuffleNotice'); bar.innerHTML = html; bar.hidden = !html; }
function preload() {
  const upcoming = deck.peek(filter());
  if (!upcoming?.art || upcoming === deck.current) return;
  const image = new Image();
  image.referrerPolicy = 'no-referrer'; image.decoding = 'async'; image.src = upcoming.art;
}
function present(game, { reverse = false, push = true, instant = false } = {}) {
  const outgoing = scene;
  scene = createScene(game, genres);
  message.hidden = true;
  main.dataset.state = 'ready';
  stage.append(scene);
  fitArt(scene);
  if (instant) { finishWipe(); outgoing?.remove(); } else wipe(stage, scene, outgoing, { reverse });
  panel(game); address(game, push); remember();
  document.title = `${game.title} | Shuffle | Playtrace`;
  say(announcement(game, genres));
  preload();
}
function explain(state, title, text, actions = '') {
  finishWipe(); scene?.remove(); scene = null;
  main.dataset.state = state;
  message.innerHTML = `<h2 class="pt-wide"></h2><p></p>${actions ? `<div class="shuffle-message__actions">${actions}</div>` : ''}`;
  message.querySelector('h2').textContent = title; message.querySelector('p').textContent = text;
  message.hidden = false;
  document.title = 'Shuffle: what should I play next? | Playtrace';
  panel(null); say(`${title}. ${text}`);
}
function deal(push = true) {
  const game = deck.next(filter());
  if (game) { notice(''); present(game, { push }); return; }
  address(null, false);
  if (deck.matching({}).length) explain('empty', 'No games match', 'Nothing playable fits both filters right now.', '<button type="button" class="shuffle-btn shuffle-btn--next" data-shuffle-clear>Clear filters</button>');
  else explain('empty', 'Nothing to shuffle', 'No game in the collection has a working playable build listed right now.', '<a class="shuffle-btn shuffle-btn--next" href="/browse/">Browse the collection</a>');
}
function back() {
  const game = deck?.previous();
  if (game) { notice(''); present(game, { reverse: true }); }
}
function press(button) { button.classList.add('is-pressed'); setTimeout(() => button.classList.remove('is-pressed'), 140); }

function bind() {
  $('shuffleNext').addEventListener('click', () => deal());
  $('shufflePrevious').addEventListener('click', back);
  $('shuffleSave').addEventListener('click', () => {
    const game = deck?.current, result = game && favorites.toggle(null, game.id);
    if (!game) return;
    if (!result) { say('Your favorites list is full. Remove a game before adding another.'); return; }
    paintSaved();
    say(result.persisted ? (result.saved ? `${game.title} saved to favorites.` : `${game.title} removed from favorites.`) : 'Saved for this visit. Browser storage is unavailable.');
    document.dispatchEvent(new CustomEvent('favorite-changed', { detail: { gameId: game.id, saved: result.saved } }));
  });
  addEventListener('storage', event => { if (event.key?.startsWith('playtrace.favorites.v1:')) paintSaved(); });
  $('shuffleFilters').addEventListener('submit', event => event.preventDefault());
  $('shuffleFilters').addEventListener('change', () => {
    const game = deck?.current, wanted = filter();
    if (!deck) return;
    if (game && deck.matching(wanted).includes(game)) { address(game, false); panel(game); preload(); }
    else deal();
  });
  message.addEventListener('click', event => {
    if (event.target.closest('[data-shuffle-clear]')) { $('shuffleGenre').value = ''; $('shuffleBrowser').checked = false; deal(); $('shuffleNext').focus(); }
    if (event.target.closest('[data-shuffle-retry]')) load();
  });
  addEventListener('popstate', () => {
    if (!deck) return;
    const params = new URLSearchParams(location.search), id = params.get('game'), before = deck.index;
    $('shuffleGenre').value = [...$('shuffleGenre').options].some(option => option.value === params.get('genre')) ? params.get('genre') : '';
    $('shuffleBrowser').checked = params.get('browser') === '1';
    if (id === deck.current?.id && scene) { panel(deck.current); return; }
    const game = deck.show(id);
    if (game) { notice(''); present(game, { reverse: deck.index < before, push: false }); } else deal(false);
  });
  // Keys act only where they do nothing else: a focused button keeps its own
  // Space and Enter, and a field keeps its arrows.
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || main.dataset.state !== 'ready') return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('.header-bar, dialog, [role="menu"], [role="listbox"]')) return;
    const field = target?.closest('select, input, textarea, [contenteditable]'), control = field || target?.closest('a[href], button, summary');
    if (event.key === 'ArrowRight' && !field) { event.preventDefault(); press($('shuffleNext')); if (!$('shuffleNext').disabled) deal(); }
    else if (event.key === 'ArrowLeft' && !field) { event.preventDefault(); press($('shufflePrevious')); back(); }
    else if ((event.key === ' ' || event.key === 'Enter') && !control) { event.preventDefault(); press($('shuffleNext')); if (!$('shuffleNext').disabled) deal(); }
  });
  let start = null;
  stage.addEventListener('touchstart', event => { start = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY, at: event.timeStamp } : null; }, { passive: true });
  stage.addEventListener('touchend', event => {
    if (!start || main.dataset.state !== 'ready') return;
    const touch = event.changedTouches[0], x = touch.clientX - start.x, y = touch.clientY - start.y, quick = event.timeStamp - start.at < 800;
    start = null;
    if (!quick || Math.abs(x) < 56 || Math.abs(x) < Math.abs(y) * 1.5) return;
    if (x < 0) { if (!$('shuffleNext').disabled) deal(); } else back();
  }, { passive: true });
  stage.addEventListener('touchcancel', () => { start = null; }, { passive: true });
  let resizing;
  addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { finishWipe(); if (scene) fitArt(scene); }, 120); });
  const header = document.querySelector('.header-bar');
  if (header && 'ResizeObserver' in window) new ResizeObserver(() => main.style.setProperty('--shuffle-top', `${header.offsetHeight}px`)).observe(header);
}
function valid(data) {
  return data && typeof data.genres === 'object' && Array.isArray(data.games) && data.games.every(game => validId(game.id) && typeof game.title === 'string' && typeof game.maker === 'string'
    && typeof game.genre === 'string' && typeof game.play === 'string' && typeof game.label === 'string' && typeof game.first === 'string' && typeof game.latest === 'string'
    && (game.posts === undefined || Array.isArray(game.posts)));
}
async function load() {
  explain('loading', 'Shuffling the games', 'One game at a time, from the ones you can open right now.');
  let data;
  try {
    const response = await fetch('/data/shuffle.json', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
    if (!valid(data)) throw new Error('Unexpected data');
  } catch {
    explain('error', 'The shuffle did not load', 'The list of games could not be read. Check your connection and try again.', '<button type="button" class="shuffle-btn shuffle-btn--next" data-shuffle-retry>Try again</button><a class="shuffle-btn shuffle-btn--quiet" href="/browse/">Browse the collection</a>');
    return;
  }
  genres = data.genres;
  deck = createDeck(data.games, { seen: remembered() });
  const params = new URLSearchParams(location.search), select = $('shuffleGenre');
  select.length = 1;
  for (const [id, label] of Object.entries(genres).sort((a, b) => a[1].localeCompare(b[1]))) if (id !== 'other') select.add(new Option(label, id));
  select.value = Object.hasOwn(genres, params.get('genre') || '') && params.get('genre') !== 'other' ? params.get('genre') : '';
  $('shuffleBrowser').checked = params.get('browser') === '1';
  const asked = params.get('game'), game = asked && deck.show(asked);
  if (game) { present(game, { push: false, instant: true }); return; }
  deal(false);
  if (asked && deck.current) {
    const text = 'That game is not in the shuffle right now, so here is another.';
    notice(text);
    // Offer its page only when there is one: the game may be listed without a playable build.
    if (validId(asked)) fetch(`/games/${asked}/`, { method: 'HEAD' }).then(response => { if (response.ok && !$('shuffleNotice').hidden) notice(`${text} <a href="/games/${asked}/">Open its project page</a>`); }).catch(() => {});
  }
}
bind();
load();
