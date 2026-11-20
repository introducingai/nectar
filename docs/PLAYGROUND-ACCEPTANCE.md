# Playground acceptance record

Updated 20 November 2026. Baseline: PR #16, commit 2db1b83c0e38b8abe4252987b67908064fe8a5d0. Acceptance remains partial.

## Automated verification

Reran npm run check, npm test and npm run build against files fetched at the baseline commit: all passed; 56 JavaScript tests passed, zero failures. This includes mocked wallet chain/account changes, simulation failures, quote identity/expiry, exact approval/revoke, receipt decoding and pending persistence. It does not replace real wallet signing or device testing.

No contract changes or deployments were performed. No server/index.mjs exists in this repository; the PumpDeck server check and SOL deposit instructions do not apply to this EVM testnet Playground.

## Existing operator evidence

The following was supplied by the owner in the earlier Nectar testing conversation, not independently retrieved from the chain in this pass. The deployed frontend commit and device were not recorded, so these observations must not be treated as full acceptance of this baseline.

| Check | Evidence | Status |
| --- | --- | --- |
| Claim | UI reported confirmed at block 154362756; transaction 0x25dd5d52c30090fc75e4ed284f7de1d375fda577bc5da75025437b69c64d970d; payout 525818811 wei to carrier 0x750f1889a4386ce3843c107a24cc8879594d7cd5 | Operator-reported success |
| Sell allowance | Owner reported “shows 0” after asking how to verify allowance | Operator-reported zero; token/spender/read block not captured |
| Wallet rejection | Owner supplied “Request cancelled in your wallet. No new transaction was submitted by this request.” | Operator-reported UI behavior; no independent wallet-history check |

## Remaining real-wallet acceptance

Use chain 46630 and test assets only. Keep keys and private RPC URLs local. Record frontend commit, browser/wallet version and device once, then record results below. Do not repeat an already established step solely to manufacture volume.

1. Connect from a different network: switch/add must reach 46630 before any action. Reject the switch once and confirm no transaction request follows.
2. Confirm a small protected buy and exact approval/sell path on the accepted frontend version. Save hashes, credited beneficiary and output/minimum evidence. Recheck allowance against the configured TEST token and sell adapter at a recorded block; revoke only if nonzero.
3. Change account or carrier after preview: the old preview must not submit. Let a preview expire and confirm a new preview is required.
4. For a pending transaction, reload and use Check receipt. If the wallet supports replacement/cancellation, record original and replacement hashes and outcome. Stop tracking is not cancellation; inspect wallet/explorer before any retry. If testnet confirmation is too fast to exercise this, mark untested rather than passed.
5. Run connect, preview, wallet handoff and return on a physical mobile wallet. A narrow desktop viewport is not mobile-wallet acceptance.
6. Record a same-block solvency read with creator liabilities, carrier liabilities including retained dust, held balance and surplus/deficit. A prior claim receipt alone does not establish this.

| Field | Result |
| --- | --- |
| Frontend commit / URL / date | Pending |
| Wallet / browser / physical device | Pending |
| Network switch / rejected switch | Pending |
| Buy / approval / sell receipts | Pending for this frontend baseline |
| Account/carrier change / expired preview | Pending real wallet |
| Reload / replacement / cancellation | Pending real wallet |
| Physical mobile handoff | Pending |
| Allowance token / spender / block / value | Pending detailed record |
| Reconciliation block / balances | Pending |
| Decision / unresolved blocker | Partial acceptance |

## Independent carrier pilot

Continue CARRIER-PILOT.md and CARRIER-DEMO.md. One external routing developer must run with their own public trader/carrier addresses, return the report and commit, describe assistance required and choose a concrete integration follow-up or rejection. The owner's tests and a second address do not establish independent participation.

No outreach or funding has been performed. Before onboarding, identify a willing participant and provide repository access through the existing private sharing arrangement. Run the read-only report first; actual signing is optional under the pilot runbook.
