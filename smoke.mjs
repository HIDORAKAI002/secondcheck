import assert from 'node:assert/strict';

const base = process.env.SECONDCHECK_URL || 'http://127.0.0.1:4173';
async function request(path, body) {
  const response = await fetch(base + path, body ? {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  } : {});
  assert.equal(response.status, 200, path + ' failed with ' + response.status);
  return response.json();
}
const run = await request('/api/cases');
if (process.env.REQUIRE_HINDSIGHT === '1') assert.equal(run.provider, 'hindsight');
const check = (caseId, useMemory, runId = run.runId) => request('/api/review', { runId, caseId, useMemory });
const cold = await check('standard', false);
assert.equal(cold.reason, 'without_memory');
const empty = await check('standard', true);
assert.equal(empty.reason, 'no_applicable_precedent');
const stored = await request('/api/retain', { runId: run.runId, confirmed: true, reviewerNote: run.precedent.note });
const warm = await check('standard', true);
assert.equal(warm.status, 'explained');
assert.equal(warm.evidence.documentId, stored.documentId);
assert.equal(warm.evidence.priorInvoice, 'DP-1017');
assert.equal(warm.evidence.priorPO, 'PO-7811');
assert.ok(warm.evidence.memoryId);
assert.ok(warm.evidence.excerpt);
assert.notEqual(cold.roundId, warm.roundId);
assert.deepEqual(cold.invoice, warm.invoice);
const boundaries = {};
for (const [caseId, reason] of Object.entries({
  duplicate: 'duplicate', 'bank-change': 'bank_change',
  'other-vendor': 'no_applicable_precedent', 'over-cap': 'no_applicable_precedent'
})) {
  const result = await check(caseId, true);
  assert.equal(result.reason, reason);
  assert.equal(result.evidence, null);
  if (caseId === 'duplicate' || caseId === 'bank-change') assert.equal(result.memory, 'blocked');
  boundaries[caseId] = result.title;
}
const otherRun = await request('/api/cases');
const isolated = await check('standard', true, otherRun.runId);
assert.equal(isolated.memory, 'miss');

console.log(JSON.stringify({
  provider: run.provider, cold: cold.title, coldRound: cold.roundId,
  warm: warm.title, warmRound: warm.roundId, invoice: warm.invoice.number,
  priorInvoice: warm.evidence.priorInvoice, priorPO: warm.evidence.priorPO,
  memoryId: warm.evidence.memoryId, chunkId: warm.evidence.chunkId,
  documentId: warm.evidence.documentId, boundaries, isolatedRun: isolated.title
}, null, 2));
