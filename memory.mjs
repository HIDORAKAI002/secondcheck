import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';

export function createHindsight({ baseUrl = 'http://127.0.0.1:8888', key = '', bank = 'secondcheck-demo', fetcher = fetch }) {
  const origin = new URL(baseUrl);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (!['http:', 'https:'].includes(origin.protocol) || (!loopback && origin.protocol !== 'https:')
      || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') {
    throw new Error('Set HINDSIGHT_BASE_URL to a local HTTP or remote HTTPS origin, with no path or credentials.');
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,80}$/.test(bank)) throw new Error('Invalid Hindsight bank name.');
  const base = origin.origin + '/v1/default/banks/' + encodeURIComponent(bank) + '/memories';
  async function call(path, body, allowEmptyLocalBank = false) {
    const response = await fetcher(base + path, {
      method: 'POST', headers: {
        'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {})
      }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      if (allowEmptyLocalBank && loopback && response.status === 404) {
        const issue = await response.json();
        if (issue?.detail === "Bank '" + bank + "' not found") return { results: [] };
      }
      throw new Error('Hindsight returned HTTP ' + response.status);
    }
    return response.json();
  }
  return {
    kind: 'hindsight',
    async retain(item) {
      const receipt = await call('', { items: [item], async: false });
      if (!receipt.success || receipt.items_count !== 1) throw new Error('Hindsight did not confirm retain');
      return { documentId: item.document_id };
    },
    async recall({ invoice, runId }) {
      const result = await call('/recall', {
        query: [invoice.vendor, invoice.route, invoice.term, 'itemized freight exception', String(invoice.freight / 100) + ' INR'].join(' '),
        tags: ['secondcheck', 'run:' + runId, 'vendor:' + invoice.vendorId, 'type:freight'],
        tags_match: 'all_strict', budget: 'low', max_tokens: 1200, include: { chunks: { max_tokens: 1400 } }
      }, true);
      if (!Array.isArray(result.results)) throw new Error('Malformed Hindsight recall result');
      return result.results;
    }
  };
}

export function createFixture(file = '.secondcheck-fixture.json') {
  const path = resolve(file);
  let pending = Promise.resolve();
  async function records() {
    try { return JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  }
  return {
    kind: 'fixture',
    retain(item) {
      const task = pending.catch(() => {}).then(async () => {
        const all = await records();
        // This explicit no-key fixture is test-only. Limit stale demo runs.
        const next = Object.fromEntries(Object.entries(all).slice(-100));
        next[item.document_id] = item;
        await writeFile(path + '.tmp', JSON.stringify(next), { mode: 0o600 });
        await rename(path + '.tmp', path);
        return { documentId: item.document_id };
      });
      pending = task;
      return task;
    },
    async recall({ invoice, runId }) {
      const all = await records();
      return Object.values(all).filter(m => m.metadata.run_id === runId && m.metadata.vendor_id === invoice.vendorId)
        .map(m => ({ ...m, id: 'fixture:' + m.document_id, text: m.content }));
    }
  };
}
