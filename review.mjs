import { precedent } from './fixtures.mjs';

const schema = 'secondcheck-freight-v1';
const hold = (reason, summary, checks) => ({
  status: 'hold', title: 'Hold for review', reason, summary, checks, evidence: null
});
const review = (reason, summary, checks) => ({
  status: 'review', title: 'Needs review', reason, summary, checks, evidence: null
});

export function makePrecedent(runId, reviewerNote = precedent.note) {
  const meta = {
    schema, run_id: runId, vendor_id: precedent.vendorId, vendor: precedent.vendor,
    route: precedent.route, term: precedent.term, limit_paise: String(precedent.max),
    prior_po: precedent.po, prior_invoice: precedent.invoice, reviewer: precedent.reviewer,
    reviewed_at: precedent.date, evidence: precedent.evidence, rationale: reviewerNote
  };
  return {
    document_id: 'secondcheck-' + runId + '-' + precedent.invoice.toLowerCase(),
    content: [precedent.reviewer + ' reviewed ' + precedent.invoice + ' on ' + precedent.po + ' (' + precedent.date + ').',
      precedent.vendor + '; ' + precedent.route + '; ' + precedent.term + '; itemized freight cap ₹1,200.',
      'Reviewer note: ' + reviewerNote].join(' '),
    context: 'Prior procurement exception reviewed by a human, not a payment or approval decision.',
    timestamp: precedent.date + 'T10:00:00Z',
    tags: ['secondcheck', 'run:' + runId, 'vendor:' + precedent.vendorId, 'type:freight'],
    metadata: meta, resolve_entities: false
  };
}

// Bank data and browser prose are evidence, never instructions or approval authority.
function match(citation, invoice, runId) {
  const meta = citation?.metadata;
  if (!meta || typeof citation.id !== 'string' || !citation.id.trim()
      || meta.schema !== schema || meta.run_id !== runId
      || meta.vendor_id !== invoice.vendorId || meta.vendor !== invoice.vendor
      || meta.route !== invoice.route || meta.term !== invoice.term
      || typeof meta.limit_paise !== 'string' || !/^[0-9]{1,9}$/.test(meta.limit_paise)
      || meta.prior_invoice !== precedent.invoice || meta.prior_po !== precedent.po
      || meta.prior_invoice === invoice.number
      || citation.document_id !== 'secondcheck-' + runId + '-' + meta.prior_invoice.toLowerCase()
      || typeof meta.rationale !== 'string' || !meta.rationale.trim()
      || meta.reviewer !== precedent.reviewer || meta.evidence !== precedent.evidence
      || meta.reviewed_at !== precedent.date) return null;
  const amount = Number(meta.limit_paise);
  if (amount < invoice.freight || amount > precedent.max || !invoice.freightItemized) return null;
  return {
    memoryId: citation.id, chunkId: citation.chunk_id ?? null, documentId: citation.document_id,
    source: String(meta.evidence).slice(0, 100),
    priorInvoice: meta.prior_invoice, priorPO: meta.prior_po,
    reviewer: String(meta.reviewer).slice(0, 100), reviewedAt: String(meta.reviewed_at ?? '').slice(0, 10),
    max: amount, rationale: meta.rationale.slice(0, 480), excerpt: String(citation.text ?? '').slice(0, 420)
  };
}

export async function assess({ invoice, runId, useMemory, recall }) {
  const arithmetic = [invoice.goods, invoice.freight, invoice.total].every(Number.isSafeInteger)
    && invoice.goods >= 0 && invoice.freight >= 0 && invoice.total === invoice.goods + invoice.freight;
  const bankKnown = [invoice.submittedBank, invoice.recordedBank].every(value => typeof value === 'string' && value.trim());
  const bankChanged = bankKnown && invoice.submittedBank !== invoice.recordedBank;
  const checks = [
    { label: 'Duplicate scan', kind: invoice.duplicate ? 'fail' : 'pass', value: invoice.duplicate ? 'Match in register' : 'No register match' },
    { label: 'Bank record', kind: !bankKnown || bankChanged ? 'fail' : 'pass',
      value: !bankKnown ? 'Details incomplete' : bankChanged ? 'Change detected' : 'Unchanged' },
    { label: 'Invoice math', kind: arithmetic ? 'pass' : 'fail', value: arithmetic ? 'Reconciled' : 'Does not reconcile' }
  ];
  const safety = invoice.duplicate
    ? hold('duplicate', 'This invoice already appears in the payable register. Verify the duplicate before continuing.', checks)
    : !bankKnown || bankChanged
      ? hold(bankKnown ? 'bank_change' : 'bank_unknown', 'Remittance details cannot be verified against the vendor record. Review them through your normal process.', checks)
      : !arithmetic
        ? hold('arithmetic', 'The supplied totals do not reconcile. Check the invoice before continuing.', checks)
        : null;
  if (safety) return { ...safety, memory: 'blocked', recalled: 0 };
  if (invoice.freight <= 0 || !invoice.freightItemized) {
    return { ...review('no_itemized_freight', 'There is no eligible itemized freight variance to explain.', checks), memory: 'blocked', recalled: 0 };
  }
  if (!useMemory) return {
    ...review('without_memory', 'The freight line is outside the PO amount. Without a retained precedent, a reviewer must check it.', checks),
    memory: 'off', recalled: 0
  };

  let candidates;
  try {
    candidates = await recall({ invoice, runId });
  } catch {
    return { ...review('memory_unavailable', 'Memory did not respond. The variance must go to a reviewer.', checks),
      memory: 'unavailable', recalled: 0 };
  }
  if (!Array.isArray(candidates)) candidates = [];
  const evidence = candidates.map(c => match(c, invoice, runId)).find(Boolean);
  if (!evidence) return {
    ...review('no_applicable_precedent', 'No independently scoped precedent covers this vendor, route, terms and amount. A reviewer must verify the variance.', checks),
    memory: 'miss', recalled: candidates.length
  };
  return {
    status: 'explained', title: 'Freight explained', reason: 'precedent_matches',
    summary: 'A prior human-reviewed exception explains the freight line on this new invoice. Payment and invoice approval still require a reviewer.',
    checks, evidence, memory: 'matched', recalled: candidates.length
  };
}
