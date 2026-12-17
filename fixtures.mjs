const base = {
  vendor: 'Deccan Paper Co.', vendorId: 'deccan-paper',
  route: 'HYD-LM17', term: 'FCA HYD', recordedBank: '•• 7314', submittedBank: '•• 7314',
  goods: 4800000, freight: 120000, total: 4920000, freightItemized: true,
  duplicate: false
};

export const cases = Object.freeze(Object.fromEntries(Object.entries({
  standard: { ...base, id: 'standard', number: 'DP-1048', po: 'PO-7842',
    label: 'Fresh invoice', description: 'Same vendor and route, new PO' },
  duplicate: { ...base, id: 'duplicate', number: 'DP-1048', po: 'PO-7842', duplicate: true,
    label: 'Duplicate', description: 'Already in the payable register' },
  'bank-change': { ...base, id: 'bank-change', number: 'DP-1048', po: 'PO-7842', submittedBank: '•• 2031',
    label: 'Changed bank', description: 'New remittance account' },
  'other-vendor': { ...base, id: 'other-vendor', vendor: 'Nandi Paper Supply', vendorId: 'nandi-paper',
    number: 'NP-2306', po: 'PO-7857', label: 'Other vendor', description: 'Same route, unrelated supplier' },
  'over-cap': { ...base, id: 'over-cap', freight: 140000, total: 4940000,
    number: 'DP-1051', po: 'PO-7850', label: 'Above cap', description: 'Same supplier and route, ₹1,400 freight' }
}).map(([id, invoice]) => [id, Object.freeze(invoice)])));

export const precedent = Object.freeze({
  invoice: 'DP-1017', po: 'PO-7811', vendor: base.vendor, vendorId: base.vendorId,
  route: base.route, term: base.term, max: 120000, reviewer: 'A. Rao (demo)', date: '2026-12-05',
  evidence: 'Freight addendum FR-17 (synthetic)',
  note: 'Freight addendum FR-17 covers separately itemized freight on Deccan Paper Co. route HYD-LM17 under FCA HYD, up to ₹1,200. Use only to explain the variance; invoice approval stays with the AP reviewer.'
});
