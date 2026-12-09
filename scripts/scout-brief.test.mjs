import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brief} from '../sdk/research/feed.mjs';
// Keep the historical review window fixed as the published directory is reviewed again.
const rows = JSON.parse(readFileSync(new URL('../research/programs.json', import.meta.url)))
  .map(row => ({...row, checked:'2026-11-24', recheckBy:'2026-11-27'}));
const now = new Date('2026-11-24T12:00:00Z');
test('active earning excludes closed snapshots, unscored testnets and builder deals', () => {
  assert.deepEqual(brief(rows,{now,view:'earning'}).map(row=>row.id), ['variational','pacifica']);
  assert.equal(brief(rows,{now,view:'deals',watch:['qfex','flop']}).length,1);
});
test('review cutoff suppresses actionable listings while preserving historical evidence', () => {
  const now = new Date('2026-11-27T00:00:00Z');
  assert.deepEqual(brief(rows,{now,view:'earning'}),[]);
  assert.ok(brief(rows,{now}).every(row=>row.status==='review-required'));
  assert.equal(brief(rows,{now:new Date('2027-01-01Z'),watch:['extended']})[0].status,'expired');
});
test('unknown IDs and invalid review dates fail explicitly', () => {
  assert.throws(()=>brief(rows,{now,watch:['missing']}),/watchlist/);
  assert.throws(()=>brief([{...rows[0],checked:'2026-02-31'}],{now}),/date/);
});
