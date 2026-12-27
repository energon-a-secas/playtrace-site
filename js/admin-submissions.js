import { dateLabel, label, safeUrl } from './collection.js';
import { $, escHtml as e } from './utils.js';

let api, entries = [], run = 0;
export function resetSubmissions() { run++; entries = []; $('submissionEntries').replaceChildren(); }
// One bad link must not hide the other games, so it is shown as plain text.
function linkMarkup(value) {
  try { const url = e(safeUrl(value)); return `<a class="text-link" href="${url}" target="_blank" rel="noopener noreferrer">${url} ↗</a>`; }
  catch { return `This link can’t be opened: ${e(String(value).slice(0, 200))}`; }
}
function showSwitch(accepting) {
  const known = typeof accepting === 'boolean', button = $('submissionSwitch');
  button.hidden = !known; button.dataset.open = String(!accepting); button.textContent = accepting ? 'Close the form' : 'Open the form';
  $('submissionSwitchState').textContent = !known ? '' : accepting ? 'The public form is open.' : 'The public form is closed.';
}
function entryMarkup(item) {
  const id = e(item.id);
  return `<article class="inbox-request" data-submission="${id}"><div class="request-meta"><span>${e(item.category)}</span><span>${e(label(item.stage))}</span><span>${e(item.platforms.join(', '))}</span><time datetime="${e(item.createdAt)}">${e(dateLabel(item.createdAt))}</time></div>
    <h4>${e(item.title)}</h4><p>By ${e(item.maker)}</p><p class="request-body">${e(item.summary)}</p><p class="request-body"><strong>How AI helped:</strong> ${e(item.aiUse)}</p>
    <p>${linkMarkup(item.projectUrl)}</p>
    ${item.status === 'open' ? `<label for="submission-note-${id}">Private note (optional)</label><textarea class="input" id="submission-note-${id}" rows="2" maxlength="1200"></textarea><div class="admin-inline"><button type="button" class="btn btn--primary" data-submission-status="approved">Approve and publish</button><button type="button" class="btn btn--secondary" data-submission-status="rejected">Reject</button></div>`
    : `${item.adminNote ? `<p>Note: ${e(item.adminNote)}</p>` : ''}${item.gameId ? `<button type="button" class="text-button" data-submission-edit="${e(item.gameId)}">Edit project ↗</button>` : ''}`}</article>`;
}
export async function loadSubmissions() {
  const current = ++run; $('refreshSubmissions').disabled = true;
  try {
    const page = await api.request(`/admin/submissions?status=${$('submissionStatus').value}`);
    if (current !== run) return;
    entries = page.entries; showSwitch(page.accepting);
    $('submissionEntries').innerHTML = entries.length ? entries.map(entryMarkup).join('') : '<p>No games here.</p>';
  } catch (error) { if (current === run) api.notice(error.message); }
  finally { $('refreshSubmissions').disabled = false; }
}
export function initSubmissions(options) {
  api = options;
  $('submissionStatus').addEventListener('change', loadSubmissions);
  $('refreshSubmissions').addEventListener('click', loadSubmissions);
  $('submissionSwitch').addEventListener('click', async () => {
    const button = $('submissionSwitch'), open = button.dataset.open === 'true'; button.disabled = true;
    try {
      showSwitch((await api.request('/admin/submissions', { method: 'PUT', body: { open } })).accepting);
      api.notice(open ? 'The form is open. The page can take two minutes to show it.' : 'The form is closed. New games are refused from now on; the page can take two minutes to show it.');
    } catch (error) { api.notice(error.message); }
    finally { button.disabled = false; }
  });
  $('submissionEntries').addEventListener('click', async event => {
    const edit = event.target.closest('[data-submission-edit]');
    if (edit) { await api.edit(edit.dataset.submissionEdit); return; }
    const button = event.target.closest('[data-submission-status]'); if (!button) return;
    const row = button.closest('[data-submission]'), buttons = row.querySelectorAll('button'), status = button.dataset.submissionStatus;
    const title = entries.find(item => item.id === row.dataset.submission)?.title || 'The game';
    buttons.forEach(node => { node.disabled = true; });
    try {
      await api.request(`/admin/submissions/${row.dataset.submission}`, { method: 'PUT', body: { status, note: row.querySelector('textarea').value } });
      api.notice(status === 'approved' ? `${title} is in the collection. Its own page appears at the next publish. Open Approved to edit it or add an image.` : `${title} was rejected.`);
      await loadSubmissions(); $('submissionStatus').focus();
    } catch (error) { api.notice(error.message); buttons.forEach(node => { node.disabled = false; }); }
  });
}
