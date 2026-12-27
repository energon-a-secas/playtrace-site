import { request } from './api.js';
import { editKey, keyPersists } from './guest-key.js';
import { dateLabel, safeUrl } from './collection.js';
import { $, escHtml as e } from './utils.js';

const states = { open: 'Waiting for review', approved: 'Listed', rejected: 'Not listed' };
const gameUrl = id => `/browse/?game=${encodeURIComponent(id)}`;
let sending = false;

async function showMine() {
  const feedbackKey = editKey(); if (!feedbackKey) return;
  try {
    const { entries } = await request('/submissions/mine', { feedbackKey });
    $('submitMine').hidden = !entries.length;
    $('submitList').innerHTML = entries.map(item => `<li>${item.gameId ? `<a href="${e(gameUrl(item.gameId))}">${e(item.title)}</a>` : `<strong>${e(item.title)}</strong>`}<span>${e(states[item.status] || item.status)} · sent ${e(dateLabel(item.createdAt))}</span></li>`).join('');
  } catch { /* The form still works when the earlier list cannot be read. */ }
}
function message(text, link) {
  $('submitMessage').textContent = text;
  if (link) $('submitMessage').insertAdjacentHTML('beforeend', ` <a class="text-link" href="${e(link)}">See its page</a>`);
}
$('submitForm').addEventListener('submit', async event => {
  event.preventDefault(); if (sending) return;
  const platforms = [...document.querySelectorAll('[name="platform"]:checked')].map(input => input.value);
  if (!platforms.length) { message('Choose where the game runs.'); document.querySelector('[name="platform"]').focus(); return; }
  try { safeUrl($('submitUrl').value.trim()); } catch { message('Use a link that starts with https://.'); $('submitUrl').focus(); return; }
  sending = true; $('submitSend').disabled = true; message('Sending…');
  try {
    const result = await request('/submissions', { method: 'POST', feedbackKey: editKey(true), body: {
      title: $('submitName').value, maker: $('submitMaker').value, projectUrl: $('submitUrl').value.trim(), summary: $('submitSummary').value,
      aiUse: $('submitAi').value, category: $('submitCategory').value, stage: $('submitStage').value, platforms, permission: $('submitPermission').checked } });
    if (result.status === 'listed') message('This game is already on Playtrace.', gameUrl(result.gameId));
    else if (result.status === 'waiting') message('This game was already sent and is waiting for review.');
    else {
      const maker = $('submitMaker').value; $('submitForm').reset(); $('submitMaker').value = maker;
      message(`Thank you. Your game is waiting for review.${keyPersists() ? ' Come back to this page to see the answer.' : ''}`);
      await showMine();
    }
  } catch (error) { message(error.message); }
  finally { sending = false; $('submitSend').disabled = false; }
});
try {
  const status = await request('/status');
  const open = status.capabilities?.submissions;
  $('submitForm').hidden = open !== true;
  if (open !== true) $('submitStatus').textContent = 'The form is closed right now. Please come back later.';
  // Makers can still read the answer to earlier games while the form is closed.
  if (open !== undefined) showMine();
} catch { $('submitStatus').textContent = 'The form could not be loaded. Please try again in a few minutes.'; }
