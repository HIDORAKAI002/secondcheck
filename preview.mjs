// Build a standalone no-network simulation from the real UI and decision rules.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const read = async name => (await readFile(new URL(name, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const [html, css, logo, fixtures, review, workbench] = await Promise.all(
  ['index.html', 'theme.css', 'brand.svg', 'fixtures.mjs', 'review.mjs', 'workbench.mjs'].map(read)
);
const apiStart = workbench.indexOf('async function api(');
const apiEnd = workbench.indexOf('\nfunction renderInvoice(', apiStart);
if (apiStart < 0 || apiEnd < 0) throw new Error('Could not remap the workbench API.');

const simulatedAPI = [
  'const simulated = new Map();',
  'function newReview() {',
  "  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');",
  '}',
  'async function api(path, body) {',
  "  if (path === 'cases') return { runId: newReview(), roundId: newReview(), cases, precedent, provider: 'fixture' };",
  "  if (path === 'retain' && body.confirmed) {",
  '    const item = makePrecedent(body.runId, body.reviewerNote);',
  "    simulated.set(body.runId, { ...item, id: 'fixture:' + item.document_id, text: item.content });",
  "    return { documentId: item.document_id, provider: 'fixture' };",
  '  }',
  "  if (path === 'review' && cases[body.caseId]) {",
  '    const invoice = cases[body.caseId];',
  '    const result = await evaluateRules({ invoice, runId: body.runId, useMemory: body.useMemory,',
  '      recall: async () => {',
  '        const saved = simulated.get(body.runId);',
  '        return saved?.metadata.vendor_id === invoice.vendorId ? [saved] : [];',
  '      }});',
  "    return { ...result, provider: 'fixture', roundId: newReview(), invoice };",
  '  }',
  "  throw new Error('Unknown preview action.');",
  '}'
].join('\n');

const js = fixtures.replaceAll(/^export /gm, '') + review.replace(/^import .*;\n/m, '').replaceAll(/^export /gm, '')
  .replace(/function assess\(/, 'function evaluateRules(') +
  workbench.slice(0, apiStart) + simulatedAPI + workbench.slice(apiEnd);
const sha = str => createHash('sha256').update(str).digest('base64');
const csp = "default-src 'none'; img-src data:; style-src 'sha256-" + sha(css) +
  "'; script-src 'sha256-" + sha(js) + "'; connect-src 'none'; form-action 'none'; base-uri 'none'";
const out = html.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n  <meta http-equiv="Content-Security-Policy" content="' + csp + '">')
  .replace('./brand.svg', 'data:image/svg+xml;base64,' + Buffer.from(logo).toString('base64'))
  .replace('./brand.svg', 'data:image/svg+xml;base64,' + Buffer.from(logo).toString('base64'))
  .replace('<link rel="stylesheet" href="./theme.css">', '<style>' + css + '</style>')
  .replace('<script type="module" src="./workbench.mjs"></script>', '<script type="module">' + js + '</script>')
  .replace('See what changes when a new invoice can cite a prior human review.', 'Interactive preview. Uses synthetic fixtures and makes no network calls.');
const path = resolve(process.argv[2] || '../SecondCheck-Interactive-Preview.html');
await writeFile(path, out, 'utf8');
console.log('Wrote', path);
