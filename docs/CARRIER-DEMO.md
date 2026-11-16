# Run the Nectar carrier demo

Goal: independently read posted incentives and reconcile hook liabilities, then simulate protected buys and sells using your own public addresses. This is an isolated Robinhood Chain testnet demo (46630), not a production routing service or audit.

## 1. Set up

Use Node.js 22 or newer. Clone this repository with your normal GitHub access, then run from its root. No npm dependency installation, Foundry installation, wallet connection or private key is required for the read-only demo.

```bash
git clone https://github.com/introducingai/nectar.git
cd nectar
read -rsp 'Testnet HTTPS RPC URL: ' RPC
echo
export RPC
read -rp 'Trader public address: ' TRADER
read -rp 'Carrier payout public address: ' CARRIER
export TRADER CARRIER
node examples/carrier-demo.mjs > carrier-demo-report.json
```

Use an RPC configured for chain 46630. The endpoint stays in your local environment and is omitted from the report. Do not share keys, passwords or RPC URLs. The report includes the public trader and carrier addresses you supplied.

## 2. Read the result

```bash
cat carrier-demo-report.json
```

Exit status 0: both simulations and accounting passed. Exit 2: a report was produced but one or both simulation checks need attention. Exit 1: setup or base reads failed. A blocked sell is not a successful sell simulation.

All reads use one captured block. The report shows current terms, pending changes, liabilities, minimum outputs and chain-derived deadlines. Re-run for fresh results. Success does not guarantee execution after the snapshot.

| Result | Next action |
| --- | --- |
| Buy fails | Trader needs at least 0.00001 test ETH for the simulated input. Real execution additionally needs gas. Check RPC access and test-pool availability. |
| Sell fails | Trader needs 1,000,000,000,000 raw TEST units. Ask the demo operator for test tokens, or acquire them via the guarded buy runbook. |
| Sell blocked / approval-required | Inspect the returned spender and requiredAllowance. Your wallet must approve exactly that amount on testnet before a successful sell simulation. |
| Accounting/setup error | Stop. Check network, endpoint freshness and deployed contracts; do not route on an incomplete report. |

An independent carrier can begin with their own payout address and an operator-funded test trader. Never substitute an operator wallet to imply that your own trader has funds or approval.

## 3. Optional exact approval

This is an on-chain transaction performed locally with your own signer. It is not part of the read-only runner. Confirm chain 46630, token `0x4a71693f45b6A206389e0E847002f4eCFAc6cCC5`, sell spender `0x0c2611aE576ce1e171AbE118DFD7705a7dE1762c`, and raw amount `1000000000000`. Use your wallet or the existing [sell runbook](GUARDED-SELL-TEST.md), replacing its example trader/carrier with yours.

Re-run the demo after approval. Simulation does not consume approval. Revoke it to zero when finished if you do not plan to execute a sell. Never use unlimited approval for this demo.

## 4. Optional execution and payout evidence

The runner deliberately does not sign or submit trades. For a full integration rehearsal, use the guarded buy/sell deployment and execution guides with your local signer, obtain fresh quotes and deadlines, and record:

1. Chain, pool, adapter, transaction hash and successful receipt.
2. Actual token/native output versus submitted minimum (native wallet changes must account for gas).
3. Carrier credit event and claimable delta, including first-credit retained dust of 1 wei.
4. Claim receipt and actual carrier payout; a separate payer makes the balance comparison simpler.
5. Same-block hook balance = creatorOutstanding + nectarOutstanding; zero adapter balances and consumed exact sell allowance.

See [the operator milestone record](TESTNET-MILESTONE-2026-11-15.md) for existing receipts. Those receipts demonstrate the original operator's run, not yours. The curve builder-code router is separate and does not execute v4 trades.

## Acceptance and feedback

A demo is reproducible when a second operator can obtain a report without sharing secrets, identify missing funds/approval without assistance, and distinguish simulation from real payout evidence. Capture the Git commit (`git rev-parse HEAD`), report and any execution receipts for review. Useful feedback: where setup blocked, whether fee-inclusive output is clear, and whether the carrier bounty justifies integrating this route.

Known limits: fixed amounts and one native-ETH/TEST pool; disposable test liquidity; unaudited adapters; no cross-market route comparison, gas estimate, autonomous signing or mainnet support.
