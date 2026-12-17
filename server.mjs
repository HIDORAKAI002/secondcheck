import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { cases, precedent } from './fixtures.mjs';
import { assess, makePrecedent } from './review.mjs';
import { createHindsight, createFixture } from './memory.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/workbench.mjs', ['workbench.mjs', 'text/javascript; charset=utf-8']],
  ['/theme.css', ['theme.css', 'text/css; charset=utf-8']],
  ['/brand.svg', ['brand.svg', 'image/svg+xml']]
]);
const headers = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
};

function json(res, status, data) {
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function input(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw Object.assign(new Error('Expected a JSON request.'), { status: 415 });
  let bytes = 0;
  const parts = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 4000) throw Object.assign(new Error('Request too large.'), { status: 413 });
    parts.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(parts)); }
  catch { throw Object.assign(new Error('Invalid JSON.'), { status: 400 }); }
}

export function createApp(memory) {
  return createServer(async (req, res) => {
    try {
      const route = new URL(req.url, 'http://localhost').pathname;
      if (req.method === 'GET' && assets.has(route)) {
        const [file, type] = assets.get(route);
        const data = await readFile(new URL(file, import.meta.url));
        res.writeHead(200, { ...headers, 'Content-Type': type });
        return res.end(data);
      }
      if (req.method === 'GET' && route === '/api/cases') return json(res, 200, {
        runId: randomUUID(), roundId: randomUUID(), cases, precedent, provider: memory.kind
      });
      if (req.method === 'POST' && ['/api/retain', '/api/review'].includes(route)) {
        const body = await input(req);
        if (!body || typeof body.runId !== 'string' || !/^[a-f0-9-]{36}$/.test(body.runId)) {
          return json(res, 400, { error: 'Invalid run. Open a new demonstration.' });
        }
        if (route === '/api/retain') {
          if (body.confirmed !== true) return json(res, 400, { error: 'Confirm the prior human review first.' });
          const note = typeof body.reviewerNote === 'string' ? body.reviewerNote.trim() : '';
          if (note.length < 16 || note.length > 480) return json(res, 400, { error: 'Enter a reviewer note of 16–480 characters.' });
          const saved = await memory.retain(makePrecedent(body.runId, note));
          return json(res, 200, { ...saved, provider: memory.kind, sourceInvoice: precedent.invoice });
        }
        if (typeof body.caseId !== 'string' || !Object.hasOwn(cases, body.caseId) || typeof body.useMemory !== 'boolean') {
          return json(res, 400, { error: 'Choose a supported invoice and memory mode.' });
        }
        const result = await assess({ invoice: cases[body.caseId], runId: body.runId, useMemory: body.useMemory, recall: memory.recall });
        return json(res, 200, { ...result, provider: memory.kind, roundId: randomUUID(), invoice: cases[body.caseId] });
      }
      return json(res, 404, { error: 'Not found.' });
    } catch (error) {
      if (error.status) return json(res, error.status, { error: error.message });
      console.error('[SecondCheck] Action failed:', error.name || 'Error');
      return json(res, 503, { error: 'The action could not complete. Check the local service and try again.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4173);
  const memory = process.env.SECONDCHECK_FIXTURE === '1'
    ? createFixture(process.env.SECONDCHECK_FIXTURE_PATH)
    : createHindsight({
      baseUrl: process.env.HINDSIGHT_BASE_URL,
      key: process.env.HINDSIGHT_API_KEY,
      bank: process.env.HINDSIGHT_BANK
    });
  createApp(memory).listen(port, '127.0.0.1', () =>
    console.log('SecondCheck at http://127.0.0.1:' + port + ' (' + memory.kind + ' mode)'));
}
