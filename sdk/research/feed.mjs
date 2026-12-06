const day = /^\d{4}-\d{2}-\d{2}$/;
const kinds = new Map([
  ['points', ['earning']],
  ['distribution', ['snapshot-closed']],
  ['testnet', ['unscored']],
  ['integration', ['builder-program', 'per-swap-program', 'fee-program', 'referral-program']],
  ['market-data', ['premarket-venue']],
]);

function utcDay(value) {
  if (!day.test(value)) throw Error('Expected a UTC date');
  const time = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw Error('Invalid UTC date');
  }
  return time;
}

export function brief(records, {view = 'all', now = new Date(), watch = []} = {}) {
  if (!['all', 'earning', 'deals', 'deadlines'].includes(view)) throw Error('Unknown feed view');
  const time = now.valueOf();
  if (!Number.isFinite(time)) throw Error('Invalid observation time');
  const seen = new Set();
  const rows = records.map(record => {
    if (!record.id || seen.has(record.id)) throw Error('Missing or duplicate program ID');
    seen.add(record.id);
    if (!kinds.get(record.kind)?.includes(record.stage)) throw Error('Invalid program stage');
    if (!Array.isArray(record.sources) || !record.sources.length ||
        !record.sources.every(url => new URL(url).protocol === 'https:')) throw Error('Missing HTTPS evidence');
    const checked = utcDay(record.checked);
    const due = utcDay(record.recheckBy);
    if (due <= checked) throw Error('Invalid review window');
    const deadline = record.deadline ? Date.parse(record.deadline) : null;
    if (deadline !== null && !Number.isFinite(deadline)) throw Error('Invalid deadline');
    let status = 'reviewed';
    if (time < checked || time >= due) status = 'review-required';
    if (deadline !== null && time > deadline) status = 'expired';
    return {...record, status};
  });
  if (watch.some(id => !seen.has(id))) throw Error('Unrecognized watchlist ID');
  return rows.filter(row => {
    if (watch.length && !watch.includes(row.id)) return false;
    if (view === 'all') return true;
    if (row.status !== 'reviewed') return false;
    if (view === 'earning') return row.kind === 'points' && row.stage === 'earning';
    if (view === 'deadlines') return Boolean(row.deadline);
    return ['integration', 'market-data'].includes(row.kind);
  });
}
