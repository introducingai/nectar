import {readFile} from 'node:fs/promises';
import {reconcileSettlements} from '../sdk/research/settlement.mjs';

try {
  const paths = process.argv.slice(2);
  if (paths.length !== 2) throw Error('Usage: node examples/payout-report.mjs credits.json receipts.json');
  const [credits, receipts] = await Promise.all(paths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  const report = reconcileSettlements(credits, receipts);
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'matched') process.exitCode = 2;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
