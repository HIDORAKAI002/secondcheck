const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const price = value => money.format(value / 100);
const text = (id, value) => { $(id).textContent = value; };
const node = (tag, words, cls) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (words) n.textContent = words;
  return n;
};
const button = [$('cold-button'), $('retain-button'), $('warm-button')];
let data, phase, active, pending, pendingToken;

async function api(path, body) {
  const response = await fetch('./api/' + path, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : {});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not reach the workbench.');
  return result;
}
function renderInvoice(invoice) {
  text('invoice-heading', invoice.vendor);
  text('invoice-id', invoice.number);
  for (const el of document.querySelectorAll('[data-invoice]')) {
    const val = invoice[el.dataset.invoice];
    el.textContent = typeof val === 'number' ? price(val) : val;
  }
  text('bankline', 'Remittance ending ' + invoice.submittedBank + ' · vendor record ' + invoice.recordedBank);
  for (const el of $('case-options').querySelectorAll('button')) el.setAttribute('aria-pressed', String(el.dataset.case === invoice.id));
}
function showOutcome({ status, title, summary, checks = [], evidence, memory = 'idle' }) {
  const glyph = { idle: '…', review: '!', hold: '×', explained: '✓' };
  const labels = { off: 'Memory off', blocked: 'Recall not run', unavailable: 'Memory unavailable',
    miss: 'No matching evidence', matched: data?.provider === 'fixture' ? 'Fixture returned evidence' : 'Hindsight recalled evidence',
    idle: 'Awaiting check' };
  $('outcome').dataset.state = status;
  text('result-glyph', glyph[status]);
  text('verdict-title', title);
  text('verdict-summary', summary);
  text('trace-label', labels[memory]);
  $('checks').replaceChildren(...checks.map(({ label, kind, value }) => {
    const row = node('div', null, 'check');
    const title = node('span', label);
    const result = node('strong', value);
    result.dataset.kind = kind;
    row.append(title, result);
    return row;
  }));
  $('source-panel').hidden = !evidence;
  if (evidence) {
    text('source-heading', evidence.priorInvoice + ' / ' + evidence.priorPO);
    text('evidence-scope', evidence.source + ' · Freight cap ' + price(evidence.max));
    text('evidence-note', evidence.rationale);
    text('evidence-meta', 'Reviewed by ' + evidence.reviewer + (evidence.reviewedAt ? ' on ' + evidence.reviewedAt : ''));
    text('evidence-document', evidence.documentId);
    text('evidence-id', evidence.memoryId);
    text('evidence-chunk', evidence.chunkId || 'None returned');
    text('evidence-excerpt', evidence.excerpt);
  }
}
function idle() {
  showOutcome({ status: 'idle', title: 'Ready for a cold check', summary: 'Review DP-1048 without access to earlier exceptions.' });
}
function drawStep(focusId) {
  for (let i = 1; i <= 3; i++) {
    const step = $('step-' + i);
    step.dataset.state = phase >= i ? 'complete' : phase === i - 1 ? 'current' : 'idle';
    step.setAttribute('aria-current', phase === i - 1 ? 'step' : 'false');
    step.querySelector('.step-num').textContent = phase >= i ? '✓' : String(i);
    button[i - 1].hidden = phase !== i - 1;
    button[i - 1].disabled = pending || !data;
  }
  $('review-card').hidden = phase !== 1;
  $('case-options').querySelectorAll('button').forEach(el => { el.disabled = phase < 3 || pending; });
  text('case-hint', phase < 3 ? 'Unlocks after the warm check.' : 'Compare a normal match with a safety hold.');
  $('new-run-button').disabled = pending || !data;
  if (focusId) $(focusId).focus({ preventScroll: true });
}
function makeCaseButtons() {
  $('case-options').replaceChildren(...Object.values(data.cases).map((invoice, index) => {
    const b = node('button', null, 'case');
    b.type = 'button';
    b.dataset.case = invoice.id;
    b.append(node('span', String(index + 1).padStart(2, '0'), 'case-num'),
      node('span', invoice.label, 'case-name'), node('small', invoice.description),
      node('span', '›', 'case-arrow'));
    b.lastChild.setAttribute('aria-hidden', 'true');
    b.addEventListener('click', () => runAction(async () => {
      active = invoice.id;
      renderInvoice(invoice);
      showOutcome({ status: 'idle', title: 'Checking this invoice', summary: 'Any earlier case result has been cleared.' });
      await assess(true, false);
    }, 'Reviewing the selected invoice…', null));
    return b;
  }));
}

async function begin() {
  if (pending) return;
  pending = true;
  drawStep();
  text('action-note', 'Loading synthetic cases…');
  try {
    data = await api('cases');
    phase = 0;
    active = 'standard';
    const fixture = data.provider === 'fixture';
    $('mode').classList.toggle('fixture', fixture);
    $('mode').lastElementChild.textContent = fixture ? 'Fixture mode · not live Hindsight' : 'Hindsight memory';
    text('memory-footer', fixture ? 'Local fixture only. This preview does not call Hindsight.' : 'Hindsight retain and recall · synthetic cases only');
    text('run-reference', 'Run ' + data.runId.slice(0, 8).toUpperCase());
    text('review-title', data.precedent.invoice + ' / ' + data.precedent.po);
    text('review-scope', data.precedent.vendor + ' · ' + data.precedent.route + ' · ' + data.precedent.term +
      ' · separately itemized freight up to ' + price(data.precedent.max));
    $('review-note').value = data.precedent.note;
    text('cold-status', 'Not checked');
    text('warm-status', 'Not checked');
    text('cold-ref', '');
    text('warm-ref', '');
    makeCaseButtons();
    renderInvoice(data.cases.standard);
    idle();
    text('action-note', '');
  } catch (e) {
    text('action-note', e.message + ' Reload to retry.');
  } finally {
    pending = false;
    drawStep();
  }
}
async function runAction(act, busyMessage, focusId, doneMessage = '') {
  if (!data || pending) return;
  const token = Symbol('action');
  pendingToken = token;
  pending = true;
  drawStep();
  text('action-note', busyMessage);
  let complete = false;
  try {
    await act();
    complete = true;
    if (pendingToken === token) text('action-note', doneMessage);
  } catch (e) { if (pendingToken === token) text('action-note', e.message); }
  finally {
    if (pendingToken === token) {
      pending = false;
      drawStep(complete ? focusId : null);
    }
  }
}
async function assess(useMemory, updateComparison = true) {
  const result = await api('review', { caseId: active, runId: data.runId, useMemory });
  showOutcome(result);
  renderInvoice(result.invoice);
  if (updateComparison) {
    text(useMemory ? 'warm-status' : 'cold-status', result.title);
    text(useMemory ? 'warm-ref' : 'cold-ref', 'Review ' + result.roundId.slice(0, 8).toUpperCase());
  }
  return result;
}
$('new-run-button').addEventListener('click', begin);
$('cold-button').addEventListener('click', () => runAction(async () => {
  await assess(false);
  phase = 1;
}, 'Checking only the invoice…', 'retain-button'));
$('retain-button').addEventListener('click', () => runAction(async () => {
  const note = $('review-note');
  if (!note.reportValidity() || note.value.trim().length < 16) throw new Error('Enter a reviewer note of 16–480 characters.');
  await api('retain', { runId: data.runId, reviewerNote: note.value, confirmed: true });
  phase = 2;
}, 'Saving the reviewer’s scoped evidence…', 'warm-button', 'Prior review saved. Check the original new invoice again.'));
$('warm-button').addEventListener('click', () => runAction(async () => {
  const result = await assess(true);
  if (result.memory === 'unavailable') throw new Error('Memory could not respond. Try the warm check again.');
  phase = 3;
}, 'Opening a fresh review and recalling evidence…', null));
begin();
