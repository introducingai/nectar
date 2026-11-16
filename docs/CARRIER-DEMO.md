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


## Report v2: earnings and costs

Terms are labeled buyPips, sellPips and noticeSeconds, with percentage displays. Missing input balances produce separate blocked results with available, required and shortfall. These thresholds cover swap input, not transaction gas.

Each simulated trade includes a carrier credit range. For sells, gross ETH notional is reconstructed as an integer range from net output and the hook fee; rounding can make a single gross figure ambiguous. The first carrier credit can retain 1 wei. These are calculated estimates, not emitted events or actual wallet payouts.

Claim cost context uses 44,022 gas from the recorded operator claim and a current eth_gasPrice sample. Contract reads and simulations remain pinned to the report block; the gas-price sample is current and not block-pinned. This benchmark is not eth_estimateGas. It excludes additional chain fees and other execution/infrastructure costs. If the sample fails, costs are unavailable, never assumed zero.

At the demo buy size the gross bounty is 25,000,000,000 wei (0.000000025 ETH). At 0.01 gwei the historical claim benchmark costs 440,220,000,000 wei, so claiming each tiny credit separately costs more than it earns. Combining credits into later claims can amortize the expense. Break-even notional is an illustrative fee-rate calculation, not a promise that the test pool supports that volume or that a larger route is profitable.

## Your router's integration point

Nectar attribution belongs in your existing v4 router's PoolManager swap call, inside its authenticated unlock callback:

```solidity
// Schematic integration point; not a complete executable router.
BalanceDelta delta = manager.swap(poolKey, params, abi.encode(carrier));
```

The carrier is one clean ABI-encoded address in hookData. The router must still implement authenticated callbacks, settle all input debts, deliver output, enforce the user's minimum/deadline and handle partial fills according to its policy. Do not copy this one line into a router without those controls. The fixed demo adapters are reference integrations, not a prerequisite for every carrier. Compare the complete fee-inclusive route and gas before choosing it; a bounty alone is not a reason to route.

Venue reach remains limited to the configured dedicated test PoolManager. Integrating with an actual venue requires confirming manager, pool, hook compatibility and economic relevance there.

## Review provenance and invitation caveats

Claude's supplied feedback reports a clean-clone onboarding run, an unfunded newcomer result, and successful simulations using the operator's funded trader with a new carrier. As contract author, Claude is not an independent carrier pilot participant. His supplied review also reports hook bytecode matching and receipt verification; those checks were not independently repeated while writing this update, and adapter bytecode was explicitly not verified.

Always include this sentence in invitations: **“It's an unaudited prototype on an isolated test pool.”** Repository access must be arranged before sharing a private setup link. A successful report is technical evidence, not carrier demand.

The test trader's exact sell approval remained after read-only simulations. To revoke locally, approve zero for the sell adapter using the trader's signer; this is an on-chain action, not something the runner performs.
