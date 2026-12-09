# Nectar integration pilot

Proposed commercial package, 24 November 2026. Available scope to quote; no customer, revenue or hosted SLA claimed.

## Customer offer

For a wallet, terminal or market team: integrate readable carrier offers and reconcile what was credited and paid. One chain, one named market/program version, one client application. Customer retains all signing keys.

Deliverables: deployment identity and evidence record; SDK integration example; protected quote/attribution path where supported; credit/claim report; reproducible acceptance fixtures; handover and two weeks of fixes for agreed scope. Unsupported programs receive a feasibility verdict before an implementation commitment.

Acceptance: customer can reproduce the report using its own addresses; stale/wrong-chain sources fail visibly; rewards are separate from trader output; credited, claimable, retained dust and paid amounts reconcile at a stated block. One external participant is required to call this an independent integration.

Excluded: custody, transaction execution service, liquidity provision, guaranteed flow, audit certification, new-chain support and indefinite maintenance. No token purchase is required.

## Pricing and delivery proposal

Internal starting hypothesis: US$750 fixed setup, 50% on agreed scope and 50% on acceptance. Cap work at 12 engineering hours; quote deviations before work starts. This is a proposed price, not market validation. Do not send invoices or accept deposits until scope, delivery date and commercial terms are agreed.

Hosted monitoring is a separate future subscription, provisionally US$49/month for one integration, at most five watched markets and 100,000 metered API requests/month. No hosted plan is currently implemented or accepting payments. Define polling/log-range costs separately from API requests. Include capped backfill, rate limits, a customer-visible usage meter and a cost cap before activation. No unlimited requests or automatic overage charges.

Illustrative economics: at US$15 infrastructure and 30 minutes support valued at US$30/hour, US$49 leaves US$19 before taxes, acquisition and other overhead. At 90 minutes support it loses US$11. Measure actual cost during the pilot; revise price or scope before scaling.

Hosted launch gate: checkpoint/reorg recovery, idempotent ingestion, tenant isolation, quota enforcement, secret handling, notification opt-in, billing/cancellation and restore tests. Alerts initially cover stale sources, changed terms and reconciliation discrepancies. Publish actual service hours and response targets only when staffed.

## Next customer action

Ask one routing developer for their chain, market/program version, current integration path and required report. Return a written scope and acceptance example. The existing CARRIER-PILOT.md remains the reproducibility runbook; this document does not authorize sending outreach.

Visitors can [request an integration on the Board](https://nectar-board.z3c4.chatgpt.site/#request-integration). The [first payout pilot](PAYOUT-PILOT.md) includes the sample, partner invitation and reproduction criteria.
