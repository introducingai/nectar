/** Convert offline Hyperliquid builder exports into Nectar schema-1 credit statements and referral summaries. */

const DECIMAL_RE = /^(-)?(\d+)(?:\.(\d+))?$/;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

/** Parse a non-negative or signed decimal string into exact raw integer units without floating point. */
export function parseDecimalToRaw(value, decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw Error('Invalid asset precision');
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw Error('Expected a decimal string amount');
  }
  const match = DECIMAL_RE.exec(value.trim());
  if (!match) throw Error('Invalid decimal amount: ' + value);
  const [, sign, whole, frac = ''] = match;
  if (frac.length > decimals) {
    throw Error('Decimal precision exceeds ' + decimals + ' digits: ' + value);
  }
  const combined = BigInt(whole + frac.padEnd(decimals, '0'));
  if (sign && combined !== 0n) return '-' + combined.toString();
  return combined.toString();
}

/**
 * Convert a Hyperliquid `userFills` or builder-fills JSON array into a Nectar schema-1 `credits` statement.
 * Rows without a positive `builderFee` (or matching another quote token when `asset` is specified) are skipped
 * and counted in `skipped` so callers can audit exclusions explicitly.
 */
export function hyperliquidFillsToCredits(fills, options) {
  if (!Array.isArray(fills)) throw Error('Expected an array of Hyperliquid fill objects');
  const {
    beneficiary,
    period,
    asset = 'USDC',
    decimals = 6,
    source = 'hyperliquid-userFills-export',
    settlement = null,
    settlementByFill,
  } = options ?? {};

  if (typeof beneficiary !== 'string' || !beneficiary.trim()) throw Error('Missing beneficiary');
  if (typeof period !== 'string' || !period.trim()) throw Error('Missing period');
  if (typeof asset !== 'string' || !asset.trim()) throw Error('Missing asset');
  if (typeof source !== 'string' || !source.trim()) throw Error('Missing source');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw Error('Invalid asset precision');
  if (settlement !== null && (typeof settlement !== 'string' || !settlement.trim())) {
    throw Error('Supply a settlement reference or null');
  }
  if (settlementByFill !== undefined && typeof settlementByFill !== 'function') {
    throw Error('settlementByFill must be a function');
  }

  const seen = new Set();
  const rows = [];
  const skipped = {noBuilderFee: 0, wrongAsset: 0};

  for (let i = 0; i < fills.length; i++) {
    const fill = fills[i];
    if (!fill || typeof fill !== 'object') throw Error('Invalid fill object at index ' + i);

    const feeToken = typeof fill.feeToken === 'string' && fill.feeToken.trim() ? fill.feeToken.trim() : null;
    if (!feeToken) throw Error('Missing feeToken at index ' + i);

    if (fill.builderFee === undefined || fill.builderFee === null || fill.builderFee === '') {
      skipped.noBuilderFee++;
      continue;
    }

    const rawAmount = parseDecimalToRaw(String(fill.builderFee), decimals);
    const amountBigInt = BigInt(rawAmount);
    if (amountBigInt < 0n) throw Error('Negative builderFee at index ' + i);
    if (amountBigInt === 0n) {
      skipped.noBuilderFee++;
      continue;
    }

    if (feeToken !== asset) {
      skipped.wrongAsset++;
      continue;
    }

    const tid = fill.tid ?? fill.hash;
    if (tid === undefined || tid === null || String(tid).trim() === '') {
      throw Error('Missing fill identifier (tid or hash) at index ' + i);
    }
    const id = 'hl-fill-' + String(tid).trim();
    if (seen.has(id)) throw Error('Duplicate fill identifier: ' + id);
    seen.add(id);

    const rowSettlement = settlementByFill ? settlementByFill(fill) : settlement;
    if (rowSettlement !== null && (typeof rowSettlement !== 'string' || !rowSettlement.trim())) {
      throw Error('Invalid settlement reference for fill ' + id);
    }

    rows.push({id, settlement: rowSettlement, amountRaw: rawAmount});
  }

  return {
    statement: {
      schema: 1,
      kind: 'credits',
      program: 'hyperliquid-builder-codes',
      beneficiary: beneficiary.trim(),
      period: period.trim(),
      asset: asset.trim(),
      decimals,
      source: source.trim(),
      rows,
    },
    skipped,
  };
}

/**
 * Inspect an offline Hyperliquid `POST /info` (`{type: "referral", user}`) response.
 * Separates USDC top-level `builderRewards` from per-token `tokenToState` entries without fabricating fill-level claims.
 */
export function readHyperliquidReferralState(record, builderAddress) {
  if (!record || typeof record !== 'object') throw Error('Expected a Hyperliquid referral state object');
  if (builderAddress !== undefined && !ADDRESS_RE.test(builderAddress)) {
    throw Error('Invalid Hyperliquid builder address');
  }
  const hasBuilderRewards = record.builderRewards !== undefined && record.builderRewards !== null;
  const builderRewardsUsdc = hasBuilderRewards ? String(record.builderRewards) : null;
  if (builderRewardsUsdc !== null) {
    const raw = BigInt(parseDecimalToRaw(builderRewardsUsdc, 6));
    if (raw < 0n) throw Error('Invalid negative builderRewards');
  }
  const claimedRewardsUsdc =
    record.claimedRewards !== undefined && record.claimedRewards !== null
      ? String(record.claimedRewards)
      : null;
  if (claimedRewardsUsdc !== null) {
    const raw = BigInt(parseDecimalToRaw(claimedRewardsUsdc, 6));
    if (raw < 0n) throw Error('Invalid negative claimedRewards');
  }

  const tokenStates = [];
  if (record.tokenToState !== undefined) {
    if (!Array.isArray(record.tokenToState)) throw Error('Invalid tokenToState format');
    for (const entry of record.tokenToState) {
      if (!Array.isArray(entry) || entry.length !== 2 || !entry[1] || typeof entry[1] !== 'object') {
        throw Error('Malformed tokenToState entry');
      }
      const [tokenIndex, state] = entry;
      if (!Number.isInteger(tokenIndex) || tokenIndex < 0) throw Error('Invalid token index in tokenToState');
      const unclaimed = state.unclaimedRewards !== undefined ? String(state.unclaimedRewards) : null;
      const claimed = state.claimedRewards !== undefined ? String(state.claimedRewards) : null;
      if (unclaimed !== null && !DECIMAL_RE.test(unclaimed)) throw Error('Invalid unclaimedRewards in tokenToState');
      if (claimed !== null && !DECIMAL_RE.test(claimed)) throw Error('Invalid claimedRewards in tokenToState');
      tokenStates.push({tokenIndex, unclaimedRewards: unclaimed, claimedRewards: claimed});
    }
  }

  return {
    program: 'hyperliquid-builder-codes',
    evidence: 'referral-info-snapshot',
    builder: builderAddress ?? null,
    builderRewardsUsdc,
    claimedRewardsUsdc,
    tokenStates,
  };
}
