# Playground review response

Review baseline: PR #16 at 97e03c9; main at 56375f5.

| Finding | Response |
| --- | --- |
| H1 surplus ETH denial | Solvency gate and surplus display in board, guarded quotes and demo runner; deficit remains blocking. |
| H2 wrong chain | Switch/add-network flow, early change listeners, faucet and manual RPC setup help. |
| H3 pending lock | Persistent local receipt records, manual check and stop-tracking control; stopping is not cancellation. |
| M1 revert text | Known minimum-output and expiry selectors mapped; reverts distinguished from connection errors. |
| M2 preview identity | Trader/carrier/chain captured and checked at transaction construction. |
| M3 chain binding | Explicit chainId on all wallet transaction requests; repeated wallet checks. |
| M4 reward evidence | Receipt credit and claim events decoded independently; malformed logs skipped. Short feed replaced by local receipts. Receipt sender is shown; no unique-user claim. |
| M5 disclosure | Explicit carrier beneficiary, current allowance and visible revoke. |
| Low findings | 60-second quote expiry, mixed-case checksum validation, focus restoration, narrower layout, stronger focus ring, formatted units, public-module syntax checks, UI tests and CSP. |

Google fonts remain external and explicitly allowed by CSP; self-hosting is deferred. Real browser-wallet signing, replacement and cancellation remain owner acceptance tests. A local 320px frame passed overflow measurement; this is not a physical mobile-wallet test. Native sell receipt output is not decoded; the page distinguishes that limit from verified credit/payout events. The site remains private and the contracts remain unaudited.
