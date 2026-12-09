import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDecimalToRaw,
  hyperliquidFillsToCredits,
  readHyperliquidReferralState,
} from '../sdk/research/hyperliquid-builder.mjs';
import {reconcileSettlements} from '../sdk/research/settlement.mjs';

test('parseDecimalToRaw converts exact decimals without floating point error', () => {
  assert.equal(parseDecimalToRaw('0.1', 6), '100000');
  assert.equal(parseDecimalToRaw('12.345678', 6), '12345678');
  assert.equal(parseDecimalToRaw('0', 6), '0');
  assert.equal(parseDecimalToRaw('-0.000000', 6), '0');
  assert.equal(parseDecimalToRaw('-1.5', 6), '-1500000');
  assert.throws(() => parseDecimalToRaw('0.1234567', 6), /exceeds 6 digits/);
  assert.throws(() => parseDecimalToRaw('1e-6', 6), /Invalid decimal/);
});

test('hyperliquidFillsToCredits converts USDC builder fills and reconciles cleanly with receipts', () => {
  const fills = [
    {tid: 1001, coin: 'ETH', fee: '0.45', builderFee: '0.1', feeToken: 'USDC'},
    {tid: 1002, coin: 'BTC', fee: '0.90', builderFee: '0.25', feeToken: 'USDC'},
    {tid: 1003, coin: 'SOL', fee: '0.20', feeToken: 'USDC'}, // no builderFee -> skipped
    {tid: 1004, coin: 'HYPE', fee: '0.15', builderFee: '0.00', feeToken: 'USDC'}, // zero -> skipped
    {tid: 1005, coin: 'PURR/USDC', fee: '0.50', builderFee: '0.05', feeToken: 'USDH'}, // other token -> skipped
  ];

  const {statement, skipped} = hyperliquidFillsToCredits(fills, {
    beneficiary: 'builder-demo',
    period: '2026-12-01..2026-12-07',
    settlement: 'hl-claim-2026w49',
    source: 'hl-builder-fills-2026w49.json',
  });

  assert.deepEqual(skipped, {noBuilderFee: 2, wrongAsset: 1});
  assert.equal(statement.schema, 1);
  assert.equal(statement.kind, 'credits');
  assert.equal(statement.program, 'hyperliquid-builder-codes');
  assert.equal(statement.rows.length, 2);
  assert.deepEqual(statement.rows, [
    {id: 'hl-fill-1001', settlement: 'hl-claim-2026w49', amountRaw: '100000'},
    {id: 'hl-fill-1002', settlement: 'hl-claim-2026w49', amountRaw: '250000'},
  ]);

  const receipts = {
    schema: 1,
    kind: 'receipts',
    program: 'hyperliquid-builder-codes',
    beneficiary: 'builder-demo',
    period: '2026-12-01..2026-12-07',
    asset: 'USDC',
    decimals: 6,
    source: 'receiving-wallet-ledger',
    rows: [{id: 'claim-1', settlement: 'hl-claim-2026w49', amountRaw: '350000'}],
  };

  const report = reconcileSettlements(statement, receipts);
  assert.equal(report.status, 'matched');
  assert.equal(report.creditedRaw, '350000');
  assert.equal(report.receivedRaw, '350000');
  assert.equal(report.differenceRaw, '0');
});

test('hyperliquidFillsToCredits rejects duplicate IDs, negative builder fees and missing feeToken', () => {
  const base = {beneficiary: 'builder-demo', period: '2026-12-01'};
  assert.throws(
    () =>
      hyperliquidFillsToCredits(
        [
          {tid: 1, builderFee: '0.1', feeToken: 'USDC'},
          {tid: 1, builderFee: '0.2', feeToken: 'USDC'},
        ],
        base
      ),
    /Duplicate fill identifier/
  );
  assert.throws(
    () => hyperliquidFillsToCredits([{tid: 2, builderFee: '-0.1', feeToken: 'USDC'}], base),
    /Negative builderFee/
  );
  assert.throws(() => hyperliquidFillsToCredits([{tid: 3, builderFee: '0.1'}], base), /Missing feeToken/);
});

test('readHyperliquidReferralState reads USDC and multi-token state without fabricating claims', () => {
  const state = readHyperliquidReferralState(
    {
      builderRewards: '124.50',
      claimedRewards: '1000.00',
      tokenToState: [
        [0, {unclaimedRewards: '124.50', claimedRewards: '1000.00'}],
        [360, {unclaimedRewards: '15.25', claimedRewards: '0.0'}],
      ],
    },
    '0x334fd4455dde94f36dd2a7c4041992ddc8407dc5'
  );
  assert.equal(state.program, 'hyperliquid-builder-codes');
  assert.equal(state.evidence, 'referral-info-snapshot');
  assert.equal(state.builderRewardsUsdc, '124.50');
  assert.equal(state.claimedRewardsUsdc, '1000.00');
  assert.equal(state.tokenStates.length, 2);
  assert.equal(state.tokenStates[1].tokenIndex, 360);

  assert.throws(() => readHyperliquidReferralState({builderRewards: '-1'}, '0x' + '1'.repeat(40)), /negative/);
  assert.throws(() => readHyperliquidReferralState({}, 'not-an-address'), /Invalid Hyperliquid builder address/);
});
