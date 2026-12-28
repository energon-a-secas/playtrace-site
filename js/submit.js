import { request } from './api.js';
import { editKey, keyPersists } from './guest-key.js';
import { dateLabel, label, safeUrl } from './collection.js';
import { titleCard } from './title-card.js';
import { $, escHtml as e } from './utils.js';

const states = { open: 'Waiting for review', approved: 'Listed', rejected: 'Not listed' };
const gameUrl = id => `/browse/?game=${encodeURIComponent(id)}`;
let sending = false;

async function showMine() {
  const feedbackKey = editKey(); if (!feedbackKey) return;
  try {
    const { entries } = await request('/submissions/mine', { feedbackKey });
    $('submitMine').hidden = !entries.length;
    $('submitList').innerHTML = entries.map(item => `<li>${item.gameId ? `<a href="${e(gameUrl(item.gameId))}">${e(item.title)}</a>` : `<strong>${e(item.title)}</strong>`}<span><span class="submit-state" data-state="${e(item.status)}">${e(states[item.status] || item.status)}</span> · sent ${e(dateLabel(item.createdAt))}</span></li>`).join('');
  } catch { /* The form still works when the earlier list cannot be read. */ }
}
function message(text, link, kind = 'error') {
  $('submitMessage').textContent = text; $('submitMessage').dataset.kind = kind;
  if (link) $('submitMessage').insertAdjacentHTML('beforeend', ` <a class="text-link" href="${e(link)}">See its page</a>`);
}
// The preview repeats the form, so it is decoration for assistive technology:
// every value goes in as text, and the title card escapes the name itself.
function preview() {
  const fill = (id, value, empty) => { $(id).textContent = value || empty; $(id).toggleAttribute('data-empty', !value); };
  const name = $('submitName').value.trim(), maker = $('submitMaker').value.trim(), genre = $('submitCategory'), stage = $('submitStage').value;
  $('previewArt').innerHTML = titleCard({ id: 'preview', category: genre.value || 'other', title: name || 'Your game' });
  fill('previewName', name, 'Your game');
  fill('previewMaker', maker && `by ${maker}`, 'by your maker name');
  fill('previewGenre', genre.value && genre.selectedOptions[0].textContent, 'Genre');
  fill('previewStage', stage && label(stage), 'Stage');
  fill('previewPlatforms', [...document.querySelectorAll('[name="platform"]:checked')].map(input => input.value).join(' · '), 'Where it runs');
  for (const count of document.querySelectorAll('[data-count]')) { const field = $(count.dataset.count); count.textContent = `${field.value.length} / ${field.maxLength}`; }
}
$('submitForm').addEventListener('input', preview);
$('submitForm').addEventListener('submit', async event => {
  event.preventDefault(); if (sending) return;
  const platforms = [...document.querySelectorAll('[name="platform"]:checked')].map(input => input.value);
  if (!platforms.length) { message('Choose where the game runs.'); document.querySelector('[name="platform"]').focus(); return; }
  try { safeUrl($('submitUrl').value.trim()); } catch { message('Use a link that starts with https://.'); $('submitUrl').focus(); return; }
  sending = true; $('submitSend').disabled = true; message('Sending…', '', 'busy');
  try {
    const result = await request('/submissions', { method: 'POST', feedbackKey: editKey(true), body: {
      title: $('submitName').value, maker: $('submitMaker').value, projectUrl: $('submitUrl').value.trim(), summary: $('submitSummary').value,
      aiUse: $('submitAi').value, category: $('submitCategory').value, stage: $('submitStage').value, platforms, permission: $('submitPermission').checked } });
    if (result.status === 'listed') message('This game is already on Playtrace.', gameUrl(result.gameId), 'note');
    else if (result.status === 'waiting') message('This game was already sent and is waiting for review.', '', 'note');
    else {
      const maker = $('submitMaker').value; $('submitForm').reset(); $('submitMaker').value = maker; preview();
      message(`Thank you. Your game is waiting for review.${keyPersists() ? ' Come back to this page to see the answer.' : ''}`, '', 'done');
      await showMine();
    }
  } catch (error) { message(error.message); }
  finally { sending = false; $('submitSend').disabled = false; }
});
try {
  const status = await request('/status');
  const open = status.capabilities?.submissions;
  $('submitForm').hidden = $('submitPreview').hidden = open !== true;
  $('submitStatus').textContent = open === true ? '' : 'The form is closed right now. Please come back later.';
  $('submitClosed').hidden = open === true;
  if (open === true) preview();
  // Makers can still read the answer to earlier games while the form is closed.
  if (open !== undefined) showMine();
} catch { $('submitStatus').textContent = 'The form could not be loaded. Please try again in a few minutes.'; }
