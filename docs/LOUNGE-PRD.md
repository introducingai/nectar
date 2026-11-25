# Nectar Lounge · first release

Decision draft · 24 November 2026 · [research brief](SCOUT-BRIEF.md) · [market and partner research](SCOUT-MARKET.md)

**Product.** A wallet developer and a farmer can enter the same room, select a program and discover who earns, for which action, on which network, until when, and what evidence they can obtain. The developer can propose an integration. A holder can follow the program and receive an update when a material term changes.

**First visit.** One pinned card carries an official source, earning stage, eligibility, cost/exposure, last review, next event and an open question. Switch between currently earning, upcoming deadlines and integration leads. A human or scout can submit a URL and question without a token. Public submissions enter a moderation queue. Music is opt-in; one shared DJ queue and one discussion thread per pinned card keep the room small. Use original or authorized streams. Retain a dated permalink when the pin rotates.

| Existing Nectar component | Next change | Acceptance |
| --- | --- | --- |
| Board, Playground, SDK and native testnet receipts | Link a native rehearsal alongside Fomo’s account referral and Zora’s per-swap candidate in the room | A developer can explain the beneficiary and payout path of all three. The Playground stays explicitly testnet. |
| Offer directory and paid pilot in PR 18 | Attach a research record by program/version. Render farmer activity and builder compensation separately | No research record enters the executable routing list through submission, payment or popularity. |
| Source brief in this branch | Review queue, immutable evidence versions, change diff, two-person room test | Two browsers see the same pin, queue and discussion. A changed snapshot deadline produces exactly one reviewed update. |
| Proposed token access | Fund a 30-day pilot of saved watches, personalized deadline alerts, change history and agent-readable export | An eligible account can redeem a bounded seat, read its own watches and hit its quota. Public and expired sessions cannot retrieve protected results. |

**Architecture and order of work**

1. **Evidence and discovery (started).** Store stable program IDs with source and review dates. Support separate earning, signup, snapshot, TGE and claim events. Social accounts such as @Airdropinsider_ and @0xValmir generate review candidates. Issuer terms establish program rules; venue data establish an instrument and observation time. Each refresh retains the old version. Unresolved conflicts suppress active alerts. Native fee credits, partner points and OTC instruments have distinct units and accounting.
2. **Room and scouts (next).** Build on the deployed Playground source after reconciling PRs 16–18. Expose the reviewed feed in the Board and Lounge. Add a URL intake, deduplication by canonical program/version, moderator tools, a hosted room state and a simple queue. Scout watches approved domains using conditional reads and a daily request cap. Changed facts produce an evidence diff and proposed card. Agents can propose targeted email/X drafts against a real integration question. An operator authorizes each first send and records replies, opt-outs and pilot decisions.
3. **Holder service.** Keep token eligibility on the chosen home chain (Robinhood intended). Research coverage may span Solana, EVM, Starknet, app accounts and testnets. Store program-specific activity network, earning unit, receiving network and identity type. Map identities only with participant consent. Use a finalized block for the epoch snapshot, nonce-based login, server-side quotas, seat cap and an operating budget funded before enrollment. Suggested pilot limits: ten watches per seat and one digest daily, urgent deadline updates deduplicated. A test entitlement can exercise this before token deployment. Never publish holder-only results in the public JSON bundle. See [token design](TOKEN-DESIGN.md).
4. **One integration pilot.** Demonstrate an Extended points statement from a consented export or scoped read credential; compare to the issuer’s account view. In parallel, scope a QFEX builder statement with their integrations team. First paid deliverable is attribution and reconciliation for a named program. Preserve trader-output priority on any future routing integration.

**First release decision.** Ship the research beta when the same dataset powers the public room and agent output; stale, closed, speculative and unscored programs never appear under “currently earning”; and a moderated submission can become a pinned opportunity. Open the holder pilot after one farmer receives a useful deadline change, one external builder reproduces a report, and maximum monthly load has a measured funding source. Track saved-to-revisited programs, verified changes delivered, independent reproductions, paid pilot interest and cost per active seat. Use opt-in counts, not wallet addresses as a proxy for unique people.

**Implementation in this branch.** Nine hand-reviewed records, a filtered Markdown/JSON brief, a reproducible dated edition and a read-only Bybit instrument discovery adapter. Run from the project root:

```sh
node examples/scout-brief.mjs --view earning
node examples/scout-brief.mjs --watch extended --view deadlines --json
node examples/scout-brief.mjs --watch qfex --view deals
node examples/premarket-scout.mjs
```

The feed checks freshness on each run. A record becomes review-required at 00:00 UTC on its recheck date. Use the all view to inspect stale records; the adapter's failed requests exit nonzero. The published research edition is a dated snapshot. Scheduled ingestion, shared room, message delivery and entitlement enforcement are subsequent increments.
