import { request } from './api.js';
import { state } from './state.js';
import { editKey } from './guest-key.js';
import { money, dateLabel, safeUrl, validateSteam, selectGames } from './collection.js';
import { $, escHtml as e, copyText, showToast } from './utils.js';
import { projectPath } from './project-url.js';
import { setOpener } from './dialogs.js';
import { keepDraft } from './feedback.js';
// events.js imports this module too; both sides only call each other after load.
import { navigation, syncDetail } from './events.js';
import { playLink, relatedSteamLink } from './icons.js';
import { verifiedSteamDemo } from './steam-demo.js';

let generation = 0, controller, pending = false, projectId = '', mediaVersion = '';
const fresh = steam => Date.now() - Date.parse(steam.checkedAt) < 36 * 3600000;
export function storeLabel(steam) {
  if (!steam) return '';
  const stateLabel = steam.type === 'demo' ? (steam.state === 'released' ? '' : 'Upcoming demo') : steam.releaseKind==='early-access' ? 'Early Access' : steam.state === 'coming-soon' ? verifiedSteamDemo(steam)?'Full game coming soon':'Coming soon' : '';
  const price = steam.type !== 'demo' && fresh(steam) && steam.priceCents !== null ? steam.isFree ? 'Free to play' : `${money(steam.priceCents)} USD` : '';
  return `${stateLabel ? `<span class="store-badge">${e(stateLabel)}</span>` : ''}${price ? `<span class="store-price">${e(price)}</span>` : ''}`;
}
function renderStore(game) {
  const steam=game.steam;
  const facts=steam?[steam.platforms?.join(', '),steam.releaseDateLabel?`${steam.state==='coming-soon'?'Expected':'Store date'}: ${steam.releaseDateLabel}`:null].filter(Boolean).join(' · '):'';
  const itch=game.availability?.provider==='itch'&&game.availability.metadataVersion===2?game.availability:null;
  const itchFacts=itch?Object.entries({Genre:itch.genres,'Made with':itch.engines,Inputs:itch.inputs,Languages:itch.languages,'AI disclosure':itch.aiDisclosure}).filter(([,values])=>values?.length):[];
  const itchBuild=itch?.browser?'Browser build on itch.io':itch?.downloadable?'Download on itch.io':itch?.purchaseOffered?'Purchase offered on itch.io':'Listed on itch.io';
  const itchLabel=itch&&(itch.status==='broken'||Date.now()-Date.parse(itch.storeCheckedAt)>=7*86400000)?`Last seen: ${itchBuild}`:itchBuild;
  $('itemDialogStore').innerHTML = steam ? `<div class="store-summary">${storeLabel(steam)}${relatedSteamLink(steam)}${facts?`<small>${e(facts)}</small>`:''}<small>${fresh(steam) ? 'US store' : 'Store details need a refresh'} · checked ${e(dateLabel(steam.checkedAt))}</small></div>`
    : itch?`<div class="store-summary"><span class="store-badge">${e(itchLabel)}</span>${itch.platforms.length?`<small>${e(itch.platforms.join(', '))}</small>`:''}<small>${itch.releaseStatus?`Creator status: ${e(itch.releaseStatus)} · `:''}Listing checked ${e(dateLabel(itch.storeCheckedAt))}</small>${itchFacts.length?`<details class="store-details"><summary>From the itch.io listing</summary><dl>${itchFacts.map(([label,values])=>`<div><dt>${e(label)}</dt><dd>${e(values.join(', '))}</dd></div>`).join('')}</dl><a class="text-link" href="${e(safeUrl(itch.sourceUrl))}" target="_blank" rel="noopener noreferrer">View source ↗</a></details>`:''}</div>`:'';
}
function mediaFor(game) {
  const seen = new Set();
  const sourceAssets=game.posts.flatMap(post => (post.assets || []).map(asset => ({ ...asset, post })));
  const storeAssets=(game.steam?.screenshots||[]).map(url=>({kind:'image',url,post:{url:game.steam.url,title:game.steam.title,createdAt:game.steam.checkedAt},sourceLabel:'Steam store'}));
  const itchAssets=(game.availability?.provider==='itch'&&game.availability.metadataVersion===2?game.availability.screenshots:[])
    .map(url=>({kind:'image',url,post:{url:game.availability.sourceUrl,title:game.availability.title,createdAt:game.availability.storeCheckedAt},sourceLabel:'itch.io listing'}));
  return [...sourceAssets,...storeAssets,...itchAssets].filter(asset => {
    if (seen.has(asset.url)) return false; seen.add(asset.url); return true;
  }).slice(0, 12);
}
function renderMedia(game) {
  const assets = mediaFor(game);
  const version = JSON.stringify([game.id, game.preview.kind, assets]);
  if (version === mediaVersion) return;
  mediaVersion = version;
  const target = $('projectMedia'); target.hidden = !assets.length && game.preview.kind !== 'video';
  target.innerHTML = assets.length ? `<details><summary>Clips &amp; screenshots <span>${assets.length}</span></summary><ul class="media-gallery">${assets.map((asset, index) => `<li>
    <div class="media-player" data-player="${index}">${asset.kind === 'image' ? `<img src="${e(asset.url)}" alt="Screenshot from ${e(asset.post.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<button type="button" class="media-play" data-play-asset="${index}">${asset.posterUrl ? `<img src="${e(asset.posterUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>▶ ${asset.kind === 'gif' ? 'Play GIF' : 'Play clip'}</span></button>`}</div>
    <a href="${e(asset.post.url)}" class="text-link" target="_blank" rel="noopener noreferrer">${asset.sourceLabel||'Original post'} · ${e(dateLabel(asset.post.createdAt))} ↗</a>
    ${asset.kind === 'video' ? '<p class="field__hint">Source preview; audio may be unavailable.</p>' : ''}</li>`).join('')}</ul></details>`
    : `<a class="text-link" href="${e(game.preview.sourceUrl)}" target="_blank" rel="noopener noreferrer">Watch the original video on Reddit ↗</a>`;
}
// Previous and next walk the list the page is showing, filters and sort included.
function place() {
  const games = selectGames(state.games, state);
  return { games, index: games.findIndex(game => game.id === state.detail?.id) };
}
function renderStep() {
  const { games, index } = place();
  $('projectPrevious').disabled = index < 1;
  $('projectNext').disabled = index < 0 || index >= games.length - 1;
  $('projectPosition').textContent = index < 0 ? '' : `${index + 1} of ${games.length}`;
}
function step(delta) {
  const { games, index } = place(), next = games[index + delta], dialog = $('itemDialog');
  if (index < 0 || !next || !$('inlineProjectEditor').hidden || !$('quickImagePanel').hidden) return;
  // A toast would sit behind the open dialog.
  if (keepDraft()) { $('feedbackMessage').scrollIntoView({ block: 'center' }); return; }
  // Replace, so Back still returns to the list in one step.
  state.game = next.id; navigation.replace(); syncDetail();
  dialog.scrollTop = 0;
  const card = document.querySelector(`.card-open[data-item="${next.id}"]`);
  if (card) setOpener(dialog, card);
  if (document.activeElement?.disabled || document.activeElement === document.body) $(delta > 0 ? 'projectPrevious' : 'projectNext').focus();
  // Restart the slide that shows which way the list moved.
  delete dialog.dataset.step; void dialog.offsetWidth; dialog.dataset.step = delta > 0 ? 'next' : 'previous';
}
function note(text, tone = '') { $('changeRequestMessage').textContent = text; $('changeRequestMessage').dataset.tone = tone; }
let copiedTimer;
function resetShare() {
  clearTimeout(copiedTimer); delete $('shareGame').dataset.copied;
  $('shareGame').querySelector('.project-icon__label').textContent = 'Copy link';
}
export function prepareProject(game) {
  const changed = projectId !== game.id;
  renderStep();
  if (changed) {
    resetShare();
    projectId = game.id; generation++;
    controller?.abort(); controller = new AbortController(); pending = false;
    $('changeRequestPanel').hidden = true; $('changeRequestForm').hidden = false;
    $('requestChange').setAttribute('aria-expanded', 'false');
    $('changeRequestForm').reset(); note(''); $('sendChangeRequest').disabled = false;
  }
  const current = generation;
  renderStore(game); renderMedia(game);
  if (!changed) return;
  // A deep link may open before the service-status request finishes. Query a
  // known Steam destination once regardless; failure keeps the saved details.
  if (!/^https:\/\/store\.steampowered\.com\/app\//.test(game.projectUrl || '')) return;
  request(`/games/${game.id}/store`, { signal: controller.signal }).then(value => {
    if (current !== generation || state.detail?.id !== game.id || value.gameId !== game.id) return;
    if (value.steam) validateSteam(value.steam, game.projectUrl);
    game.steam = value.steam;
    // Store hydration can discover a demo after the catalogue was rendered.
    const links=$('itemDialogLinks'),focused=links.contains(document.activeElement);
    links.innerHTML=playLink(game);if(focused)links.querySelector('a')?.focus({preventScroll:true});
    renderStore(game); renderMedia(game);
  }).catch(() => { /* A source link remains usable when store metadata is unavailable. */ });
}
export function closeProject() {
  generation++; controller?.abort(); pending = false; projectId = ''; mediaVersion = '';
  $('projectMedia').querySelectorAll('video').forEach(video => { video.pause(); video.removeAttribute('src'); video.load(); });
  resetShare(); delete $('itemDialog').dataset.step;
}
export function bindProject() {
  const dialog = $('itemDialog');
  $('projectPrevious').addEventListener('click', () => step(-1));
  $('projectNext').addEventListener('click', () => step(1));
  // Arrow keys step too, except where they already mean something.
  dialog.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest('input, textarea, select, video, audio, [contenteditable], [role="tab"], [role="radio"]')) return;
    event.preventDefault(); step(event.key === 'ArrowRight' ? 1 : -1);
  });
  dialog.addEventListener('animationend', event => { if (event.target === dialog || event.target.parentElement === dialog) delete dialog.dataset.step; });
  $('shareGame').addEventListener('click', async () => {
    const id = state.detail?.id;
    if (!id) return;
    const copied = await copyText(new URL(projectPath(id), location.origin).href);
    showToast(copied ? 'Project link copied.' : 'Could not copy. Copy the address from your browser.');
    if (!copied || state.detail?.id !== id) return;
    resetShare(); $('shareGame').dataset.copied = ''; $('shareGame').querySelector('.project-icon__label').textContent = 'Link copied';
    copiedTimer = setTimeout(resetShare, 2400);
  });
  $('gameTimeline').addEventListener('click', event => {
    const list = $('gameTimeline');
    if (event.target.closest('[data-unfold-history]') && state.detail) {
      list.dataset.unfolded = state.detail.id;
      const revealed = [...list.querySelectorAll('li[hidden]')];
      list.querySelector('.timeline__gap').remove();
      revealed.forEach(item => { item.hidden = false; });
      revealed[0]?.querySelector('a')?.focus({ preventScroll: true });
      return;
    }
    const unfold = event.target.closest('[data-unfold-excerpt]');
    if (!unfold) return;
    const folded = unfold.previousElementSibling.toggleAttribute('data-folded');
    unfold.setAttribute('aria-expanded', String(!folded));
    unfold.textContent = folded ? 'Show the whole excerpt' : 'Show less';
  });
  $('jumpFeedback').addEventListener('click', () => { $('feedbackChoice-idea').focus({ preventScroll: true }); $('feedbackTitle').scrollIntoView({ block: 'start' }); });
  $('requestChange').addEventListener('click', () => {
    $('changeRequestPanel').hidden = false;
    $('requestChange').setAttribute('aria-expanded', 'true');
    const ready = state.service?.capabilities?.changeRequests;
    $('changeRequestForm').hidden = !ready;
    note(ready ? '' : 'Change requests are temporarily unavailable. Please use Sources & privacy for the correction contact.', 'error');
    if (ready) $('changeKind').focus();
    $('changeRequestPanel').scrollIntoView({ block: 'nearest' });
  });
  $('closeChangeRequest').addEventListener('click', () => { $('changeRequestPanel').hidden = true; $('requestChange').setAttribute('aria-expanded', 'false'); $('requestChange').focus(); });
  $('changeRequestForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !state.detail) return;
    const id = state.detail.id, current = generation;
    const body = $('changeBody').value.trim(), link = $('changeUrl').value.trim();
    if (body.length < 12) { note('Add a little more detail, at least 12 characters.', 'error'); $('changeBody').focus(); return; }
    try { if (link) safeUrl(link); } catch { note('Use an HTTPS link for the suggested source.', 'error'); $('changeUrl').focus(); return; }
    pending = true; $('sendChangeRequest').disabled = true; note('Sending your request…');
    try {
      await request(`/games/${id}/change-requests`, { method: 'POST', feedbackKey: editKey(true),
        body: { kind: $('changeKind').value, body, suggestedUrl: link || null } });
      if (current !== generation) return;
      $('changeRequestForm').hidden = true; note('Request received. An admin will review it in the private inbox. Thank you for helping keep this project accurate.', 'saved');
    } catch (error) { if (current === generation) note(error.message, 'error'); }
    finally { if (current === generation) { pending = false; $('sendChangeRequest').disabled = false; } }
  });
  $('projectMedia').addEventListener('click', event => {
    const button = event.target.closest('[data-play-asset]');
    if (!button || !state.detail) return;
    const asset = mediaFor(state.detail)[Number(button.dataset.playAsset)];
    if (!asset) return;
    const container = button.closest('.media-player');
    if (asset.kind === 'video') {
      container.innerHTML = `<video controls playsinline preload="metadata" aria-label="Video from the original post" src="${e(asset.url)}" ${asset.posterUrl ? `poster="${e(asset.posterUrl)}"` : ''}></video><p class="media-error field__hint" hidden>Playback is unavailable here. Open the original post below.</p>`;
      const video = container.querySelector('video');
      video.addEventListener('error', () => { container.querySelector('.media-error').hidden = false; });
      video.focus(); video.play().catch(() => {});
    } else {
      container.innerHTML = `<img src="${e(asset.url)}" alt="Animated preview from the maker" referrerpolicy="no-referrer"><button type="button" class="text-button" data-stop-gif="${button.dataset.playAsset}">Stop GIF</button>`;
      container.querySelector('button').focus();
    }
  });
  $('projectMedia').addEventListener('click', event => {
    if (event.target.closest('[data-stop-gif]') && state.detail) { mediaVersion = ''; renderMedia(state.detail); $('projectMedia').querySelector('summary').focus(); }
  });
}
