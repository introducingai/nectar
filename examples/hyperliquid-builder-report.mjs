import {readFile} from 'node:fs/promises';
import {hyperliquidFillsToCredits} from '../sdk/research/hyperliquid-builder.mjs';
import {reconcileSettlements} from '../sdk/research/settlement.mjs';

try {
  if (process.argv.length < 5 || process.argv.length > 7) {
    throw Error(
      'Usage: node examples/hyperliquid-builder-report.mjs fills.json beneficiary period [receipts.json] [settlement-ref]'
    );
  }
  const [, , fillsPath, beneficiary, period, receiptsPath, settlementRef] = process.argv;
  const fills = JSON.parse(await readFile(fillsPath, 'utf8'));
  const {statement, skipped} = hyperliquidFillsToCredits(fills, {
    beneficiary,
    period,
    settlement: settlementRef ?? null,
    source: fillsPath,
  });

  if (!receiptsPath) {
    console.log(JSON.stringify({statement, skipped}, null, 2));
  } else {
    const receipts = JSON.parse(await readFile(receiptsPath, 'utf8'));
    const report = reconcileSettlements(statement, receipts);
    console.log(JSON.stringify({report, skipped}, null, 2));
    if (report.status !== 'matched') process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
