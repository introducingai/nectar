# Nectar: first independent carrier pilot

## Objective

Have one external bot, wallet or routing developer reproduce the testnet demo using their own trader and carrier addresses, then identify one concrete integration blocker or next step. A second operator passing the demo proves reproducibility, not demand or production safety.

Start with a developer who already controls a routing path and can run Node.js. Expand to three participants after the first setup issues are fixed. These are participant criteria, not verified leads.

## Invitation — draft, not sent

> I’m building Nectar: markets publish readable terms for paying the bots, wallets and agents that bring them trades.
>
> We have a working Robinhood Chain testnet demo with protected buys/sells, carrier credits and claims. Would you try a short developer walkthrough using your own public addresses? The default runner only reads and simulates; it never asks for a private key or sends transactions.
>
> I’d like to learn whether the integration is straightforward and what would stop you using it. I can provide test ETH and TEST tokens if needed. It’s an unaudited prototype on an isolated test pool.

Attach the [setup guide](CARRIER-DEMO.md) after confirming the participant can access the repository. Do not make the repository or private board public merely to resolve access. No fee, launch, revenue or integration commitment is implied.

## Operator preparation

- Confirm repository access before the session. The private board is optional; the CLI is the reproducible path.
- Ask only for public trader and carrier addresses. Never ask for keys, keystore files, passwords or private RPC URLs.
- Arrange test ETH and TEST token funding with the participant. Funding is not automatic and has not been performed by this kit.
- Buy simulation needs at least 0.00001 test ETH; any actual approval/trade/claim additionally needs gas.
- Sell simulation needs 1,000,000,000,000 raw TEST units and sufficient allowance for the deployed sell adapter.
- Use the configured dedicated test PoolManager. This is not evidence of integration with a canonical production venue.
- Record the Git commit and network. Do not compare snapshots from different blocks as though they were one state.

## Independent test

1. Participant follows [CARRIER-DEMO.md](CARRIER-DEMO.md) with Node 22+, a chain-46630 HTTPS RPC, and their own public addresses.
2. Run the report before approval. If funded, the buy should simulate; a sell with zero allowance should report blocked, not pass.
3. Participant independently checks token, spender and exact approval amount in the guide, then approves using their local signer if they choose to complete the sell simulation.
4. Run again. Both simulations should pass at the report's captured block and hook accounting should match.
5. Participant returns the report and commit hash, excluding RPC URL and all secrets. Note assistance needed; do not silently substitute the operator's already-prepared addresses.
6. Optional: execute a small trade and claim using the existing runbook. Record receipts separately from simulation results. This requires the participant's own signing actions and is not required for the read-only pilot.
7. Revoke remaining approval when finished if the participant does not intend to trade again.

The operator's existing successful report at block 154115372 is a baseline only: both simulations passed; held 169,469,232,350 wei = creator liabilities 169,469,232,349 wei + retained carrier accounting 1 wei. This is user-supplied output, not a fresh independent verification.

## Three questions after the run

1. Where would reading these terms and attaching attribution fit in your existing routing code?
2. Would the expected bounty cover your integration and operating costs on a competitively quoted route? What volume or rate would make a pilot worthwhile?
3. What single change would let you test this with your own routing logic?

Do not treat positive comments as adoption. Ask whether the participant wants a specific next technical step, with an owner and a date.

## Success and decisions

| Observation | Decision |
| --- | --- |
| Cannot run without repeated help | Fix onboarding before inviting more participants. |
| Simulation passes but economics or venue coverage are irrelevant | Record the objection; prioritize evidence about the relevant venue before adding features. |
| Developer identifies a real integration point and agrees to test it | Scope one adapter/integration experiment with that developer. |
| No one wants a follow-up after three completed pilots | Revisit the carrier proposition and target segment before expanding infrastructure. |

Pilot targets are internal hypotheses: one independent complete report, a clear record of assistance, and one explicit follow-up decision. No promised completion time or adoption threshold is established.

## Feedback record — copy per participant

- Participant alias / developer role:
- Permission to identify publicly: no unless explicitly granted
- Date and Git commit:
- Trader/carrier addresses included in returned report: yes/no
- Network and report block:
- Funding source and preparation required:
- Buy result:
- Sell before approval:
- Sell after approval:
- Accounting result:
- Assistance needed / first blocking step:
- Actual execution receipts (optional; not simulated):
- Integration point:
- Economics or venue objection:
- Requested change:
- Follow-up agreed / owner / date:
- Outcome: not started / blocked / independently reproduced / integration follow-up / declined

Keep private contact details out of committed records. No outreach has been sent and no participant has been recruited by creating this document.
