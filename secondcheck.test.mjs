import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { cases, precedent } from './fixtures.mjs';
import { assess, makePrecedent } from './review.mjs';
import { createFixture, createHindsight } from './memory.mjs';
import { createApp } from './server.mjs';

const runId = '44fb4e32-862e-43ba-9e97-5fa22589a250';
const item = makePrecedent(runId);
const cited = { ...item, id: 'proof-fact', text: item.content, chunk_id: 'chunk-01' };
const adjudicate = (overrides = {}, hits = [cited]) => assess({
  invoice: cases.standard, runId, useMemory: true, recall: async () => hits, ...overrides
});

test('cold never calls memory; same new invoice warm cites a genuinely different prior invoice', async () => {
  let reads = 0;
  const recall = async () => { reads++; return [cited]; };
  const cold = await adjudicate({ useMemory: false, recall });
  assert.equal(cold.title, 'Needs review');
  assert.equal(cold.memory, 'off');
  assert.equal(reads, 0);
  const warm = await adjudicate({ recall });
  assert.equal(warm.title, 'Freight explained');
  assert.equal(warm.evidence.priorInvoice, 'DP-1017');
  assert.equal(warm.evidence.priorPO, 'PO-7811');
  assert.equal(warm.evidence.memoryId, 'proof-fact');
  assert.equal(reads, 1);
});

test('duplicate, bank changes and malformed invoice arithmetic get held before recall', async () => {
  for (const invoice of [cases.duplicate, cases['bank-change'], { ...cases.standard, total: 1 },
    { ...cases.standard, submittedBank: '', recordedBank: '' }]) {
    const result = await adjudicate({ invoice, recall: async () => assert.fail('No recall on safety hold') });
    // assess catches upstream failure, so require explicit result proving no call.
    assert.equal(result.memory, 'blocked');
    assert.equal(result.status, 'hold');
    assert.equal(result.evidence, null);
  }
});

test('out-of-scope vendor, route, term and size never clear, even if retrieval returns the wrong note', async () => {
  for (const invoice of [cases['other-vendor'], cases['over-cap'], { ...cases.standard, route: 'OTHER' },
    { ...cases.standard, term: 'DDP', number: 'DP-1101' }]) {
    assert.equal((await adjudicate({ invoice })).reason, 'no_applicable_precedent');
  }
  assert.equal((await adjudicate({ invoice: { ...cases.standard, freightItemized: false } })).memory, 'blocked');
});

test('wrong run, malformed evidence, missing reviewer and same-invoice self-match are ignored', async () => {
  for (const metadata of [
    { run_id: randomUUID() }, { prior_invoice: 1234 }, { prior_invoice: ['DP-1017'] },
    { prior_po: 'PO-0011' }, { reviewer: ' ' }, { evidence: ' ' }, { reviewed_at: undefined },
    { limit_paise: ['120000'] }, { rationale: ' ' }
  ]) {
    const result = await adjudicate({}, [{ ...cited, metadata: { ...cited.metadata, ...metadata } }]);
    assert.equal(result.reason, 'no_applicable_precedent', JSON.stringify(metadata));
  }
  assert.equal((await adjudicate({ invoice: { ...cases.standard, number: precedent.invoice } })).reason, 'no_applicable_precedent');
  assert.equal((await adjudicate({}, [{ ...cited, id: 17 }])).reason, 'no_applicable_precedent');
});

test('timeout does not masquerade as a Hindsight success or fall back silently', async () => {
  const result = await adjudicate({ recall: async () => { throw new Error('test timeout'); } });
  assert.equal(result.memory, 'unavailable');
  assert.equal(result.evidence, null);
  assert.equal(result.title, 'Needs review');
});

test('Hindsight request is scoped by run and vendor and explicitly includes chunks', async () => {
  const requests = [];
  const adapter = createHindsight({
    baseUrl: 'https://service.example/', key: 'unit-test-only', bank: 'isolated',
    fetcher: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => url.endsWith('/recall') ? { results: [cited] } : { success: true, items_count: 1 } };
    }
  });
  const retained = await adapter.retain(item);
  assert.equal(retained.documentId, item.document_id);
  const warm = await adapter.recall({ invoice: cases.standard, runId });
  assert.deepEqual(warm, [cited]);
  const [write, read] = requests;
  assert.equal(write.url, 'https://service.example/v1/default/banks/isolated/memories');
  assert.equal(write.options.headers.Authorization, 'Bearer unit-test-only');
  assert.equal(JSON.parse(write.options.body).async, false);
  const query = JSON.parse(read.options.body);
  assert.equal(query.tags_match, 'all_strict');
  assert.ok(query.tags.includes('run:' + runId));
  assert.ok(query.tags.includes('vendor:deccan-paper'));
  assert.ok(query.include.chunks);
  assert.throws(() => createHindsight({ baseUrl: 'http://service.example' }));
  assert.throws(() => createHindsight({ baseUrl: 'https://user:test@service.example' }));
});

test('real app HTTP entry point: safe fixture persistence, new-round isolation and static allowlist', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'secondcheck-test-'));
  const path = join(dir, 'fixture.json');
  const app = createApp(createFixture(path));
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.address().port;
  const post = (route, body) => fetch(base + '/api/' + route, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  try {
    const html = await fetch(base + '/');
    assert.equal(html.status, 200);
    assert.match(await html.text(), /Invoice exception desk/);
    assert.equal((await fetch(base + '/.env')).status, 404);
    assert.equal((await fetch(base + '/memory.mjs')).status, 404);
    const start = await (await fetch(base + '/api/cases')).json();
    const payload = { caseId: 'standard', runId: start.runId, useMemory: false };
    const cold = await (await post('review', payload)).json();
    assert.equal(cold.title, 'Needs review');
    const reject = await post('retain', { ...payload, reviewerNote: precedent.note, confirmed: false });
    assert.equal(reject.status, 400);
    const saved = await post('retain', { ...payload, reviewerNote: precedent.note, confirmed: true });
    assert.equal(saved.status, 200);
    const warm = await (await post('review', { ...payload, useMemory: true })).json();
    assert.equal(warm.status, 'explained');
    assert.notEqual(warm.roundId, cold.roundId);
    assert.deepEqual(warm.invoice, cold.invoice);
    assert.equal(warm.provider, 'fixture');
    const newRun = await (await fetch(base + '/api/cases')).json();
    const other = await (await post('review', { ...payload, runId: newRun.runId, useMemory: true })).json();
    assert.equal(other.reason, 'no_applicable_precedent');
    const restarted = createFixture(path);
    const recipes = await restarted.recall({ invoice: cases.standard, runId: start.runId });
    assert.equal(recipes.length, 1);
    assert.equal(recipes[0].metadata.prior_invoice, 'DP-1017');
  } finally {
    app.closeAllConnections();
    await new Promise(resolve => app.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});

test('only the exact missing local bank is an empty result; remote and gateway errors fail closed', async () => {
  const recall = async (baseUrl, status, detail) => createHindsight({
    baseUrl, bank: 'sandbox-test', fetcher: async () => ({
      ok: false, status, json: async () => ({ detail })
    })
  }).recall({ invoice: cases.standard, runId });
  assert.deepEqual(await recall('http://127.0.0.1:8888', 404, "Bank 'sandbox-test' not found"), []);
  await assert.rejects(recall('http://127.0.0.1:8888', 404, 'Route missing'), /HTTP 404/);
  await assert.rejects(recall('https://service.example', 404, "Bank 'sandbox-test' not found"), /HTTP 404/);
  await assert.rejects(recall('http://127.0.0.1:8888', 503, 'Unavailable'), /HTTP 503/);
});
