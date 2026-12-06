/** Compare owner-provided statements for one settlement cohort, using integer asset units. */
export function reconcileSettlements(credits, receipts) {
  const fields = ['program', 'beneficiary', 'period', 'asset', 'decimals'];
  function validate(statement, kind) {
    if (statement?.schema !== 1 || statement.kind !== kind || !Array.isArray(statement.rows)) {
      throw Error('Expected a version 1 ' + kind + ' statement');
    }
    for (const field of [...fields.filter(key => key !== 'decimals'), 'source']) {
      if (typeof statement[field] !== 'string' || !statement[field].trim()) throw Error('Missing ' + field);
    }
    if (!Number.isInteger(statement.decimals) || statement.decimals < 0 || statement.decimals > 36) {
      throw Error('Invalid asset precision');
    }
    const seen = new Set();
    for (const row of statement.rows) {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || seen.has(row.id)) {
        throw Error('Missing or duplicate entry ID in ' + kind);
      }
      seen.add(row.id);
      if (row.settlement !== null && (typeof row.settlement !== 'string' || !row.settlement.trim())) {
        throw Error('Supply a settlement reference or null');
      }
      if (typeof row.amountRaw !== 'string' || !/^(0|-?[1-9]\d*)$/.test(row.amountRaw)) {
        throw Error('Amounts must be signed integer strings in raw asset units');
      }
    }
  }
  validate(credits, 'credits');
  validate(receipts, 'receipts');
  for (const key of fields) {
    if (credits[key] !== receipts[key]) throw Error('Statement scope differs on ' + key);
  }
  if (credits.source === receipts.source) throw Error('Provide separately identified source statements');
  const groups = new Map();
  const unlinked = [];
  const totals = {credits:0n, receipts:0n};
  for (const statement of [credits, receipts]) {
    for (const row of statement.rows) {
      const amount = BigInt(row.amountRaw);
      totals[statement.kind] += amount;
      if (row.settlement === null) {
        unlinked.push({kind:statement.kind, id:row.id, settlement:null, amountRaw:row.amountRaw});
        continue;
      }
      if (!groups.has(row.settlement)) groups.set(row.settlement, {credits:[], receipts:[]});
      groups.get(row.settlement)[statement.kind].push({id:row.id, amountRaw:row.amountRaw});
    }
  }
  const batches = [];
  for (const [settlement, entries] of groups) {
    const sum = rows => rows.reduce((value, row) => value + BigInt(row.amountRaw), 0n);
    const difference = sum(entries.credits) - sum(entries.receipts);
    let status = 'matched';
    if (!entries.receipts.length) status = 'receipt-missing';
    else if (!entries.credits.length) status = 'credit-missing';
    else if (difference !== 0n) status = 'difference';
    batches.push({settlement, ...entries, differenceRaw:String(difference), status});
  }
  const status = !credits.rows.length && !receipts.rows.length ? 'empty'
    : unlinked.length || batches.some(row => row.status !== 'matched') ? 'review' : 'matched';
  return {
    schema:1, ...Object.fromEntries(fields.map(key => [key, credits[key]])), status,
    sources:{credits:credits.source, receipts:receipts.source},
    creditedRaw:String(totals.credits), receivedRaw:String(totals.receipts),
    differenceRaw:String(totals.credits - totals.receipts), batches, unlinked,
  };
}
