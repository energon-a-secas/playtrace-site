import { makerLabel, directGame } from './maker-submissions.js';
import { state } from './state.js';
import { categoryChoices, categoryLabel, sourceHeadline, sourceOnlySummary, projectPlatforms, selectGames, collectionPulse, label, dateLabel, money } from './collection.js';
import { CONFIG } from './config.js';
import { $, escHtml as e } from './utils.js';
import { projectPath } from './project-url.js';
import { icon, playLink } from './icons.js';
import { titleCard } from './title-card.js';
import { traceLine } from './trace-line.js';
import { syncMakers } from './maker-combobox.js';
import { linkBroken } from './link-health.js';
import { stalledNotice } from './freshness.js';
import { redditScoreBadge } from './reddit-score.js';

const arrow = '<span aria-hidden="true">↗</span>';
const genre = id => categoryLabel(id, state.catalog);
// An unknown stage says nothing on a card; the project notes still name it.
const stageBadge = game => game.stage === 'unknown' ? '' : `<span class="stage-badge stage-badge--${e(game.stage)}"><span class="status-dot" aria-hidden="true"></span>${e(label(game.stage))}</span>`;
const sourceLink = (url, text, className = 'text-link') => `<a class="${className}" href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(text)} ${arrow}<span class="sr-only"> (opens in a new tab)</span></a>`;

const artUrl = game => game.preview.posterUrl || (game.preview.kind === 'image' ? game.preview.url : null);
function image(game, priority = false) {
  const url = artUrl(game);
  return `<div class="game-image${url ? '' : ' game-image--missing'}" data-preview-kind="${e(game.preview.kind)}" data-art="${e(game.id)}">${url ? `<img src="${e(url)}" alt="${e(game.preview.alt || game.title)}" width="640" height="400" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer">` : titleCard(game)}<span class="image-fallback">${directGame(game.id) ? 'No preview yet' : `Preview on the original post ${arrow}`}</span></div>`;
}

const stageNames = { released: 'Released', playable: 'Playable', prototype: 'In development' };
// One removable chip for each filter that narrows the list. Sorting only orders it.
function activeFilters() {
  const maker = state.author && makerLabel(state.games.find(game => game.author.name.toLowerCase() === state.author.toLowerCase()) || { author: state.author });
  return [
    state.query.trim() && ['query', 'Search', `“${state.query.trim()}”`],
    state.category !== 'all' && ['category', 'Genre', genre(state.category)],
    state.platform !== 'all' && ['platform', 'Platform', projectPlatforms.find(platform => platform.id === state.platform)?.label || state.platform],
    state.stage !== 'all' && ['stage', 'Stage', stageNames[state.stage] || label(state.stage)],
    maker && ['author', 'Maker', maker],
    state.following && ['following', 'Showing', 'Favorites'],
  ].filter(Boolean);
}

// Wide cards are placed for the three-column grid, in reading order: one fits
// only where two columns are still free, so no row is left with a hole.
function wideCards(games) {
  let column = 0, since = 9;
  return games.map(game => {
    const wide = column < 2 && since > 4 && Boolean(artUrl(game)) && game.posts.length > 2;
    column = (column + (wide ? 2 : 1)) % 3; since = wide ? 0 : since + 1;
    return wide;
  });
}

let optionsGames;
let listVersion = '';
let filterVersion = '';
let chipVersion = '';
let platformCounts = new Map(), platformSelection;
export function render() {
  if (optionsGames !== state.games) {
    optionsGames = state.games;
    const genreCounts = new Map();
    for (const game of state.games) genreCounts.set(game.category, (genreCounts.get(game.category) || 0) + 1);
    const genres = categoryChoices(state.catalog).filter(category => genreCounts.has(category.id) || category.id === state.category);
    $('categorySelect').innerHTML = '<option value="all">All genres</option>' + genres.map(category => `<option value="${e(category.id)}">${e(category.label)}</option>`).join('');
    $('genreRail').innerHTML = `<button type="button" class="genre-pick" data-genre-filter="all" aria-pressed="${state.category === 'all'}">All genres <span>${state.games.length}</span></button>`
      + [...genres].sort((a, b) => (genreCounts.get(b.id) || 0) - (genreCounts.get(a.id) || 0)).map(category => `<button type="button" class="genre-pick" data-genre="${e(category.id)}" data-genre-filter="${e(category.id)}" aria-pressed="${state.category === category.id}">${e(category.label)} <span>${genreCounts.get(category.id) || 0}</span></button>`).join('');
    platformCounts = new Map();
    for (const game of state.games) { const id = game.distribution?.id || 'unlisted'; platformCounts.set(id, (platformCounts.get(id) || 0) + 1); }
    platformSelection = undefined;
  }
  if (platformSelection !== state.platform) {
    platformSelection = state.platform;
    $('platformSelect').innerHTML = '<option value="all">All platforms</option>' + projectPlatforms
      .filter(platform => platformCounts.has(platform.id) || platform.id === state.platform)
      .map(platform => `<option value="${platform.id}">${e(platform.label)} (${platformCounts.get(platform.id) || 0})</option>`).join('');
  }
  if ($('searchInput').value !== state.query) $('searchInput').value = state.query;
  $('categorySelect').value = state.category; $('platformSelect').value = state.platform; $('sortSelect').value = state.sort; syncMakers(state.games, state.author);
  document.querySelectorAll('button[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === state.view)));
  document.querySelectorAll('[data-stage], [data-stage-target]').forEach(button => button.setAttribute('aria-pressed', String((button.dataset.stage || button.dataset.stageTarget) === state.stage)));
  document.querySelectorAll('[data-genre-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.genreFilter === state.category)));
  const active = activeFilters(), filtered = active.length > 0;
  $('clearFilters').disabled = !filtered;
  $('activeFilterBar').hidden = !filtered;
  // Chips are only rewritten when they change, so the one in use keeps focus.
  const nextChips = JSON.stringify(active);
  if (nextChips !== chipVersion) {
    chipVersion = nextChips;
    $('activeFilters').innerHTML = active.map(([key, name, value]) => `<li><button type="button" class="filter-chip" data-clear-filter="${key}"${key === 'category' ? ` data-genre="${e(state.category)}"` : ''} aria-label="Remove filter: ${e(name)} ${e(value)}"><span class="filter-chip__name">${e(name)}</span> ${e(value)}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></li>`).join('');
  }
  $('filterToggle').dataset.count = filtered ? String(active.length) : '';
  const loading = state.status === 'loading';
  $('collectionResults').setAttribute('aria-busy', String(loading));
  $('collectionLoading').hidden = state.loaded || !loading;
  $('collectionError').hidden = state.status !== 'error';
  $('collectionErrorText').textContent = state.status !== 'error' ? '' : state.catalogSnapshot
    ? `Browsing a saved collection from ${dateLabel(state.catalog.snapshotAt)}. Live feedback and account updates are temporarily unavailable.` : state.catalogPartial
    ? 'Older projects could not be loaded. Search and filters currently cover the loaded projects. Retry to load the full collection.'
    : state.loaded ? 'Could not refresh. The last loaded collection is still here.' : 'The collection could not be loaded. Please try again.';
  const games = selectGames(state.games, state);
  const filters = JSON.stringify([state.query, state.category, state.platform, state.stage, state.author, state.following, state.sort]);
  if (filters !== filterVersion) { filterVersion = filters; state.visibleLimit = 60; }
  const visible = games.slice(0, state.visibleLimit || 60);
  $('resultCount').textContent = !state.loaded ? loading ? 'Loading collection…' : 'Collection unavailable'
    : state.catalogPartial ? `${games.length} matches · ${state.games.length} of ${state.catalogTotal} projects loaded${loading ? ' · Loading older projects…' : ''}`
      : `${games.length} of ${state.games.length} projects${loading ? ' · Refreshing…' : ''}`;
  const list = $('itemList'); list.hidden = !state.loaded || !games.length; list.dataset.view = state.view;
  // Background pages must not replace unchanged cards and steal keyboard focus.
  // Full records still invalidate same-ID edits, even at the same timestamp.
  const nextList = JSON.stringify([visible, state.isAdmin, state.follows]);
  if (nextList !== listVersion) {
    listVersion = nextList;
    const wide = wideCards(visible);
    list.innerHTML = visible.map((game, index) => card(game, wide[index], index < 3)).join('');
  }
  $('collectionMore').hidden = visible.length >= games.length;
  $('collectionShown').textContent = `Showing ${visible.length} of ${games.length} matching projects`;
  $('showMoreGames').textContent = `Show ${Math.min(60, games.length - visible.length)} more projects`;
  $('collectionEmpty').hidden = !state.loaded || Boolean(games.length);
  $('emptyTitle').textContent = state.following ? 'Your next find is waiting' : 'No projects match this view';
  $('emptyDescription').textContent = state.following ? 'Tap the star on a game to save it here.' : 'Try another genre, maker or search. The whole collection is one reset away.';
  if (state.catalogPartial && !state.following) {
    $('emptyTitle').textContent = 'No matches in the projects loaded so far';
    $('emptyDescription').textContent = loading ? 'Older projects are still loading. Results will update as they arrive.' : 'Retry loading the archive to search all projects.';
  }
  $('emptyReset').hidden = !filtered;
  $('authorContext').hidden = !state.author;
  $('authorContext').textContent = state.author ? `Following the work of ${makerLabel(state.games.find(game => game.author.name.toLowerCase() === state.author.toLowerCase()) || { author: state.author })}. Each project keeps its own source timeline.` : '';
  $('followingFilter').setAttribute('aria-pressed', String(state.following));
  $('followingCount').hidden = !state.follows.length; $('followingCount').textContent = String(state.follows.length);
  if (state.loaded) renderOverview();
  if ($('profileSignIn')) { $('profileSignIn').hidden = state.signedIn || CONFIG.accountsReady !== true; $('profileStatus').textContent = state.accountError || `${state.follows.length} favorites saved${state.signedIn ? '' : ' on this device'}`; }
  renderAccount();
}

function card(game, wide = false, priority = false) {
  const headline = sourceHeadline(game), saved = state.follows.includes(game.id);
  const price = game.steam?.type !== 'demo' && game.steam?.state === 'released' && Date.now()-Date.parse(game.steam.checkedAt)<36*3600000 && game.steam.priceCents !== null ? (game.steam.isFree ? 'Free to play' : `${money(game.steam.priceCents)} USD`) : '';
  const latest = [...game.posts].sort((a,b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))[0];
  const trace = traceLine(game, { width: 96, minDays: 1 }), play = playLink(game);
  const history = game.posts.length > 1 ? `${game.posts.length - 1} ${game.posts.length === 2 ? 'update' : 'updates'}` : directGame(game.id) ? 'Added by its maker' : 'First post';
  return `<li${wide ? ' data-span="2"' : ''}><article class="collection-item" data-genre="${e(game.category)}"><div class="collection-item__preview">${image(game, priority)}<button type="button" class="card-favorite favorite-star" data-favorite="${e(game.id)}" aria-label="${saved ? 'Remove from' : 'Save to'} favorites: ${e(game.title)}" aria-pressed="${saved}" title="Save to favorites">${icon('star')}</button>${state.isAdmin ? `<button type="button" class="card-edit" data-edit-project="${e(game.id)}" aria-label="Edit project: ${e(game.title)}" title="Edit project">${icon('edit')}<span>Edit</span></button>` : ''}</div>
    <div class="collection-item__body"><div class="game-meta"><button class="genre-chip" type="button" data-category="${e(game.category)}" aria-label="Filter by ${e(genre(game.category))}">${e(genre(game.category))}</button>${stageBadge(game)}</div><h3><a class="card-open" href="${projectPath(game)}" data-item="${e(game.id)}" aria-label="Explore ${e(game.title)}">${e(game.title)}</a></h3><div class="card-byline"><button class="maker-link" type="button" data-author="${e(game.author.name)}">by ${e(makerLabel(game))}</button><time datetime="${e(game.updatedAt)}">${e(dateLabel(game.updatedAt))}</time></div>${headline ? `<p class="project-headline collection-item__headline">${e(headline)}</p>` : ''}${sourceOnlySummary(game) ? '' : `<p class="collection-item__description">${e(game.summary)}</p>`}<div class="card-update"><span>${linkBroken(game) ? 'Link needs attention · ' : ''}${history}</span>${trace}${redditScoreBadge(game)}</div><div class="collection-item__foot"><div class="card-store">${play}${price ? `<span class="card-price">${e(price)}</span>` : ''}</div>${directGame(game.id) ? '' : `<a class="card-shortcut brand-action" data-brand="reddit" href="${e(latest.url)}" target="_blank" rel="noopener noreferrer" aria-label="Latest Reddit post for ${e(game.title)} (opens in a new tab)" title="Latest Reddit post">${icon('reddit')}${play ? '' : `<span>Latest post</span>${arrow}`}</a>`}</div></div></article></li>`;
}

function renderOverview() {
  const pulse = collectionPulse(state.games);
  for (const node of document.querySelectorAll('[data-stage-count]')) node.textContent = String(node.dataset.stageCount === 'all' ? pulse.games : state.games.filter(game => game.stage === node.dataset.stageCount).length);
  for (const node of document.querySelectorAll('[data-stage-bar]')) node.style.width = `${pulse.games ? 100 * state.games.filter(game => game.stage === node.dataset.stageBar).length / pulse.games : 0}%`;
  const source = state.catalog.source;
  const history = state.service?.history;
  const stalled = stalledNotice(source);
  $('historyStatus').className = stalled ? 'archive-status archive-status--stalled' : 'archive-status';
  $('historyStatus').textContent = stalled || (history?.state === 'ok'
    ? `Available history checked from ${dateLabel(history.communityCreatedAt)}. Newest updates appear first.`
    : history?.scannedThrough ? `History checked from ${dateLabel(history.communityCreatedAt)} through ${dateLabel(history.scannedThrough)}. Historical projects are being added alongside new updates.`
      : 'Newest updates first. Collecting the community’s history from December 2022.');
  const stamp = `${source.mode === 'scheduled' && source.lastSuccessfulIngestAt ? 'Archive refreshed' : 'Archive snapshot'} ${dateLabel(source.retrievedAt)} · ${pulse.posts} source posts`;
  $('collectionProvenance').textContent = state.catalogSnapshot ? `Saved collection · ${dateLabel(state.catalog.snapshotAt)} · ${pulse.posts} source posts` : stamp;
  $('sourceDetails').textContent = `Retrieved ${new Date(source.retrievedAt).toLocaleString('en-US', { timeZone: 'UTC' })} UTC. ${source.coverageThrough ? `Latest included source date: ${dateLabel(source.coverageThrough)}.` : 'Archive coverage is not yet confirmed.'}`;
  const removalUrl = new URL(CONFIG.removalContact || 'https://balise.neorgon.com/report/');
  if (removalUrl.hostname === 'balise.neorgon.com') {
    removalUrl.pathname = '/report/'; removalUrl.hash = encodeURIComponent(JSON.stringify({ v: 1, site: 'playtrace-site', url: location.href, target: null }));
  }
  $('removalLink').href = removalUrl.href;

}

// The banner keeps a title card under the picture, so a preview that fails to
// load leaves lettering behind instead of an empty box.
function bannerArt(game) {
  const url = game.preview.posterUrl || (game.preview.kind === 'image' ? game.preview.url : null);
  return `<div class="game-image${url ? '' : ' game-image--missing'}" data-preview-kind="${e(game.preview.kind)}">${titleCard(game)}${url ? `<img src="${e(url)}" alt="${e(game.preview.alt || game.title)}" width="1280" height="560" fetchpriority="high" decoding="async" referrerpolicy="no-referrer">` : ''}</div>`;
}

// Long histories open on the latest posts and the first one; the posts in
// between wait behind one button. An excerpt past this length folds.
const TRACE_HEAD = 4, EXCERPT_FOLD = 320;
function tracePost(post, { latest, first, hidden }) {
  const mark = latest ? 'Latest' : first ? 'First post' : '';
  const long = post.excerpt.length > EXCERPT_FOLD;
  return `<li class="timeline__post"${latest ? ' data-latest' : ''}${first ? ' data-first' : ''}${hidden ? ' hidden' : ''}><div class="timeline__date"><time datetime="${e(post.createdAt)}">${e(dateLabel(post.createdAt))}</time><span>${e(label(post.kind))}</span>${mark ? `<strong>${mark}</strong>` : ''}</div><div class="timeline__entry"><h4>${sourceLink(post.url, post.title)}</h4>${post.excerpt ? `<p${long ? ' data-folded' : ''}>${e(post.excerpt)}</p>${long ? `<button type="button" class="text-button timeline__unfold" data-unfold-excerpt aria-expanded="false">Show the whole excerpt</button>` : ''}` : ''}</div></li>`;
}

// The two parts of an open project that arrive after its browse entry.
export function renderSourceText(game) {
  $('itemDialogDescription').textContent = game.summary;
  const list = $('gameTimeline'), posts = game.posts;
  const times = posts.map(post => Date.parse(post.createdAt));
  const newest = times.indexOf(Math.max(...times)), oldest = times.lastIndexOf(Math.min(...times));
  // The record lists posts newest first; fold only when that holds.
  const folded = list.dataset.unfolded !== game.id && posts.length > TRACE_HEAD + 3 && newest === 0 && oldest === posts.length - 1;
  const between = posts.length - TRACE_HEAD - 1;
  list.innerHTML = posts.map((post, index) => {
    const item = tracePost(post, { latest: posts.length > 1 && index === newest, first: posts.length > 1 && index === oldest, hidden: folded && index >= TRACE_HEAD && index < posts.length - 1 });
    return folded && index === TRACE_HEAD ? `<li class="timeline__gap"><button type="button" class="btn btn--sm" data-unfold-history>Show ${between} posts in between</button></li>${item}` : item;
  }).join('');
}

export function renderDetail(game) {
  state.detail = game; state.detailSignals = null; state.detailSignalError = '';
  $('itemDialogTitle').textContent = game.title;
  $('itemDialogTitle').toggleAttribute('data-long', game.title.length > 40);
  $('itemDialogHeadline').textContent = sourceHeadline(game);
  $('itemDialogHeadline').hidden = !sourceHeadline(game);
  $('projectRepository').hidden = !game.repositoryUrl;
  if (game.repositoryUrl) $('projectRepository').href = game.repositoryUrl; else $('projectRepository').removeAttribute('href');
  $('itemDialogMedia').innerHTML = bannerArt(game);
  $('itemDialogCategory').innerHTML = `<span class="project-kind__genre" data-genre="${e(game.category)}">${e(genre(game.category))}</span><span>${e(label(game.stage))}</span>${game.reviewStatus === 'source-described' ? '<span>Source-described</span>' : ''}`;
  $('itemDialogAuthor').innerHTML = `Shared by <button class="text-button" type="button" data-author="${e(game.author.name)}">${e(makerLabel(game))}</button>`;
  $('itemDialogDescription').hidden = Boolean(sourceHeadline(game)) && sourceOnlySummary(game);
  $('itemDialogFacts').innerHTML = `<div><dt>First shared</dt><dd>${e(dateLabel(game.firstSeenAt))}</dd></div><div><dt>Latest update</dt><dd>${e(dateLabel(game.updatedAt))}</dd></div>${game.distribution ? `<div><dt>Project platform</dt><dd>${sourceLink(game.distribution.url, game.distribution.label)}</dd></div>` : ''}${game.platforms.length ? `<div><dt>Runs on</dt><dd>${e(game.platforms.join(', '))}</dd></div>` : ''}`;
  $('itemDialogTags').innerHTML = (game.distribution ? `<li class="platform-badge">${icon(game.distribution.id)}${e(game.distribution.label)}</li>` : '') + game.tags.map(tag => `<li>${e(tag)}</li>`).join('');
  $('itemDialogLinks').innerHTML = playLink(game);
  $('projectSource').hidden = directGame(game.id);
  $('projectSource').href = [...game.posts].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0].url;
  $('projectSource').dataset.brand = 'reddit'; $('projectSource').classList.add('brand-action');
  $('projectSource').innerHTML = `${icon('reddit')}<span class="project-icon__label" aria-hidden="true">Latest Reddit post</span>`;
  $('projectResearch').href = `/feedback/?game=${game.id}`;
  $('inlineProjectEditor').hidden = true; $('quickImagePanel').hidden = true; $('fullImageEditor').href = `/admin/?game=${game.id}#projectImageTitle`;
  $('editThumbnail').hidden = !state.isAdmin; $('editProject').hidden = !state.isAdmin; if (!state.isAdmin) $('inlineProjectEditor').hidden = true;
  $('projectSource').setAttribute('aria-label', `${game.preview.kind === 'video' ? 'Watch original post on Reddit' : 'Original post'} (opens in a new tab)`);
  renderSourceText(game);
  $('itemDialogSource').textContent = `${game.preview.storage === 'r2' ? 'Preview stored with permission recorded.' : 'Preview hosted at its original source.'} Listing does not imply creator verification or an offer for sale.`;
  $('timelineCount').textContent = `${game.posts.length} source ${game.posts.length === 1 ? 'post' : 'posts'}`;
  const trace = traceLine(game, globalThis.innerWidth < 700 ? { width: 320, height: 46 } : { width: 720, height: 58 });
  const dates = game.posts.map(post => post.createdAt).sort();
  $('projectTrace').hidden = !trace;
  // The drawing's own label says the same as the caption beside it.
  $('projectTrace').innerHTML = trace ? `<p>${[dates[0], dates.at(-1)].map(date => `<time datetime="${e(date)}">${e(dateLabel(date))}</time>`).join(`<span>${trace.match(/aria-label="([^"]*)"/)[1]}</span>`)}</p><div aria-hidden="true">${trace}</div>` : '';
  renderAccount();
}

export function renderAccount() {
  const accountsReady = CONFIG.accountsReady === true;
  const following = state.follows.includes(state.detail?.id);
  $('followGame').setAttribute('aria-label', following ? 'Remove from favorites' : 'Save to favorites');
  $('followGame').querySelector('.project-icon__label').textContent = following ? 'Saved' : 'Favorite';
  $('editThumbnail').hidden = !state.isAdmin; $('editProject').hidden = !state.isAdmin; if (!state.isAdmin) $('inlineProjectEditor').hidden = true;
  $('followGame').disabled = false;
  $('followGame').setAttribute('aria-pressed', String(following));
  $('followGame').hidden = false;
  $('followingFilter').disabled = false;
  $('followingFilter').title = state.following ? 'Show all games' : 'Show favorites';
  $('followingFilter').setAttribute('aria-label', state.following ? 'Show all games' : 'Show favorites');
  $('deleteMyData').disabled = !accountsReady || state.accountBusy || !state.service?.capabilities?.following;
  $('confirmDelete').disabled = !accountsReady || state.accountBusy;
  if (!accountsReady) { $('deleteConfirm').hidden = true; $('privacyMessage').textContent = 'Account features are not available yet.'; }
}

export function renderSignals() {
  if (!$('priceSignals')) return;
  const summary = state.detailSignals;
  $('retrySignals').hidden = !state.detailSignalError || !state.service?.capabilities?.signals;
  if (state.detailSignalError) { $('priceSignals').textContent = state.detailSignalError; return; }
  if (!summary) { $('priceSignals').textContent = 'Loading price signals…'; return; }
  if (summary.state === 'insufficient') { $('priceSignals').innerHTML = '<p>A distribution appears after five accounts respond. Individual estimates stay private.</p>'; return; }
  const buckets = summary.buckets.filter(bucket => Number.isInteger(bucket.count) && bucket.count >= 0 && Number.isInteger(bucket.minCents) && Number.isInteger(bucket.maxCents));
  if (buckets.length !== 5 || buckets.reduce((sum, bucket) => sum + bucket.count, 0) !== summary.count) { $('priceSignals').textContent = 'Price signals could not be read. Please try again.'; return; }
  $('priceSignals').innerHTML = `<p class="signal-summary"><strong>${e(money(summary.medianCents))}</strong> median · ${summary.count} accounts</p><ul class="histogram" aria-label="Willingness to pay in USD">${buckets.map(bucket => `<li><span>${bucket.maxCents === 0 ? '$0' : `${money(bucket.minCents)}–${money(bucket.maxCents)}`}</span><meter min="0" max="${summary.count}" value="${bucket.count}" aria-label="${e(money(bucket.minCents))} to ${e(money(bucket.maxCents))}: ${bucket.count} accounts"></meter><span>${bucket.count}</span></li>`).join('')}</ul><p class="field__hint">Nonbinding research, not sales or purchase commitments.</p>`;
}
