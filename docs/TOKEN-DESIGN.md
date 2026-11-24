# Nectar token: proposed service-access design

24 November 2026. Design proposal only. No token contract, sale, entitlement or launch commitment is created by this document.

## Purpose and boundaries

Explore a token that unlocks a bounded service allowance around Nectar's hosted indexing, alerts and reconciliation. Core INectar reads, routing and claims remain open; ordinary paid subscriptions remain available. Carrier rewards remain in each market's payout asset. Token balances never buy verification, preferential route placement or control of earned claims.

Do not launch the token as working service utility before authentication, metering and the funded service are operational. The token is not necessary for the protocol to work; its additional value must be demonstrated through service use.

## First implementation candidate

Prefer an epoch-based access pilot over a new locking contract for the first release. A proposed pilot has 100 seats, 30-day epochs and 10,000 API requests per seat per epoch. These are engineering assumptions, not published benefits. Determine the token threshold only after supply and allocation modeling; no arbitrary number is selected here.

At a published snapshot block, eligible wallets can register a seat by signing a domain-bound, expiring nonce. Registration consumes a seat once per epoch. Subsequent transfers do not create additional eligibility for that same snapshot. Bind the quota to the registered account and epoch; reject replayed signatures. Multiple funded wallets can qualify: address limits are not person-level Sybil protection. Account for that in the total seat cap.

The allowance is a service benefit, not yield. It neither accrues cash nor compounds. Tokens are not burned to pay for usage in this candidate. Extra usage requires an ordinary subscription or stops at the cap. Specify allocation when oversubscribed before publication; no discretionary unpublished priority.

## Who pays

Token holding does not generate hosting revenue. Reserve the maximum cost for an epoch before opening it. Do not count unsold treasury tokens, token appreciation or prospective sales as operating cash.

Illustrative budget: 100 seats × 10,000 calls × US$0.0001 marginal cost = US$100; add US$50 fixed infrastructure and US$150 support = US$300 per epoch. At ten times marginal cost, total becomes US$1,200. These are stress assumptions, not measured provider prices. RPC indexing/backfill and notifications need separate caps and measured costs. Six epochs require US$1,800 baseline or US$7,200 stressed under these assumptions.

Pre-fund each offered epoch, meter usage, and stop accepting new seats if the budget cannot cover them. Honor already issued allowances under published terms. Announce changes before future epochs. No lifetime promise, passive yield, automatic buyback or revenue share is proposed.

## Launch parameters to resolve

| Decision | Proposed constraint | Still needed |
| --- | --- | --- |
| Supply | Fixed cap; no hidden mint authority | Exact units and distribution model |
| Team allocation | Public vesting; no undisclosed liquid tranche | Percentage, cliff and duration |
| Treasury | Separate operating cash, token reserve and liquidity accounts | Controllers, multisig policy and reporting |
| Liquidity | Finite disclosed budget; no depth/price promise | Actual available funds and venue mechanics |
| Access threshold | Affordable to service sustainably at maximum enrollment | Supply, seat demand and measured costs |
| Chain/venue | Robinhood intended | Current network availability, token support and venue compatibility |

Model circulating supply at launch and every unlock, concentrated ownership, no new buyers, clustered selling, token-price collapse and a tenfold service-cost increase. Use the chosen venue's actual liquidity model before assigning percentages. Contract review and jurisdiction-specific launch review remain release gates; this document makes no legal classification.

## Release gates

1. Reviewed product release and reconciled public deployment; unresolved wallet checks recorded.
2. At least one independent integration report; paid pilot or explicit evidence about why someone would buy the service.
3. Working service, quotas and funded epoch; test transfer/replay abuse and maximum utilization.
4. Final supply/unlock/liquidity model and published admin powers; review token and any entitlement contracts.
5. Launch page distinguishes shipped functions, experimental features, service limits and planned work.

Campaigns remain separate sponsor-funded accounting. Neither token holdings nor access budgets back native carrier liabilities. Maintained-liquidity incentives remain a later experiment.
