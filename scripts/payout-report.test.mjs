import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcileSettlements} from '../sdk/research/settlement.mjs';
const fixture = kind => JSON.parse(readFileSync(new URL('../examples/fixtures/pilot-' + kind + '.json', import.meta.url)));
test('batched credits match once and partial receipts remain open', () => {
  const result = reconcileSettlements(fixture('credits'), fixture('receipts'));
  assert.deepEqual([result.creditedRaw, result.receivedRaw, result.differenceRaw], ['7500000','6000000','1500000']);
  assert.deepEqual(result.batches.map(row => row.status), ['matched','difference']);
  assert.equal(result.status,'review');
});
test('net zero across different references is insufficient and unlinked entries stay visible', () => {
  const credits=fixture('credits'), receipts=fixture('receipts');
  receipts.rows[1].amountRaw='3000000';
  assert.equal(reconcileSettlements(credits,receipts).status,'matched');
  receipts.rows[1].settlement='batch-c';
  const result=reconcileSettlements(credits,receipts);
  assert.equal(result.differenceRaw,'0');
  assert.deepEqual(result.batches.map(row=>row.status),['matched','receipt-missing','credit-missing']);
  receipts.rows[1].settlement=null;
  assert.equal(reconcileSettlements(credits,receipts).unlinked.length,1);
});
test('rejects scope, provenance, repeated entries and numeric rounding', () => {
  for(const field of ['asset','program','beneficiary','period','decimals']){
    const receipts=fixture('receipts');
    receipts[field]=field==='decimals'?18:'another';
    assert.throws(()=>reconcileSettlements(fixture('credits'),receipts),/scope/);
  }
  const credits=fixture('credits'), receipts=fixture('receipts');
  assert.throws(()=>reconcileSettlements(credits,{...receipts,source:credits.source}),/source/);
  receipts.rows.push(receipts.rows[0]);
  assert.throws(()=>reconcileSettlements(credits,receipts),/duplicate/);
  receipts.rows.pop();
  receipts.rows[0].amountRaw=0.1;
  assert.throws(()=>reconcileSettlements(credits,receipts),/integer/);
});
test('preserves large raw units, reversals and empty statements', () => {
  const credits=fixture('credits'), receipts=fixture('receipts');
  credits.rows=[]; receipts.rows=[];
  assert.equal(reconcileSettlements(credits,receipts).status,'empty');
  for (const statement of [credits, receipts]) {
    statement.rows=[{id:'1',settlement:'a',amountRaw:'9007199254740993123'},{id:'2',settlement:'a',amountRaw:'-1'}];
  }
  const result=reconcileSettlements(credits,receipts);
  assert.equal(result.receivedRaw,'9007199254740993122');
  assert.equal(result.status,'matched');
});
test('unlinked evidence exports only normalized fields and preserves the source side', () => {
  const credits=fixture('credits'), receipts=fixture('receipts');
  credits.rows=[{id:'credit-1',settlement:null,amountRaw:'5',kind:'receipts',privateNote:'omit me'}];
  assert.deepEqual(reconcileSettlements(credits,receipts).unlinked,[{kind:'credits',id:'credit-1',settlement:null,amountRaw:'5'}]);
});
