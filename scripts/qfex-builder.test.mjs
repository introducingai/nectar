import test from 'node:test';
import assert from 'node:assert/strict';
import {readQfexBuilderConfig} from '../sdk/research/qfex-builder.mjs';
const record = {builder_code:'example', builder_fee_share_bps:3000, qfex_fee_share_bps:5000,
  created_at:'2026-10-29T12:00:00Z',updated_at:'2026-11-01T08:00:00Z'};
test('QFEX adapter reads the configured share and emits no earnings or payment',()=>{
  assert.deepEqual(readQfexBuilderConfig(record),{program:'qfex-builders',apiVersion:'2026-10-29',
    evidence:'configured-fee-share',builder:'example',builderShareBps:3000,venueShareBps:5000,updatedAt:record.updated_at});
});
test('QFEX adapter rejects mismatched versions and impossible configurations',()=>{
  for (const field of [{$schema:'another-version'}, {builder_fee_share_bps:5100},{qfex_fee_share_bps:4000},
    {updated_at:'2025-01-01T00:00:00Z'},{updated_at:'2026-11-01'}, {builder_code:''}]) {
    assert.throws(()=>readQfexBuilderConfig({...record,...field}));
  }
});
