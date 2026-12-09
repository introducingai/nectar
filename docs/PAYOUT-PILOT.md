# First independent payout report

Give one external builder a statement they can reproduce from their own records. QFEX is the first candidate. The example files use fictional entries. No partner has supplied a settlement export or accepted a report yet.

## What QFEX documents

The authenticated builder-code endpoint exposes the current builder code, configured fee share in basis points and update time. User trade rows include a fill ID, order ID and fee. Those rows alone establish neither the builder beneficiary nor the amount paid. Obtain the settings effective for the sample period. QFEX’s headline maximum is 50% of eligible trading fees. [Builder program](https://www.qfex.com/builders) · [Builder settings](https://docs.qfex.com/api-reference/rest/2026-10-29/user/builder-code-details) · [User trades](https://docs.qfex.com/api-reference/rest/2026-10-29/user/user-trades)

To inspect a participant’s redacted builder configuration offline, run `node examples/qfex-builder-config.mjs redacted-builder-code.json`. The adapter extracts the configured share and update time. It accepts a builder alias. It never infers historical credits from today’s configuration.

## Pilot invitation draft

Subject — Can a QFEX builder reconcile one settlement?

We’re building Nectar for apps that earn fees by bringing trades to a market. We want to test whether one builder can reproduce a QFEX payout from its own records. Is there a builder statement tying eligible fills and their fee basis to the credited beneficiary, settlement reference and payment? Could a willing builder share one redacted example alongside the corresponding receiving-account entry? We’ll return a line-by-line comparison for the builder to check. We only need read-only exports, with identifiers consistently aliased. How are batched payments, precision and corrections represented?

## Run the report

From the repository root, run the following command. Substitute two locally normalized files when a participant consents. Keep real exports out of Git and the public intake form.

```sh
node examples/payout-report.mjs examples/fixtures/pilot-credits.json examples/fixtures/pilot-receipts.json
```

The two JSON files are Nectar’s pilot interchange format. They are independent inputs from a program credit statement and the receiving account. Populate schema 1, kind, program/version, beneficiary alias, settlement period, canonical asset and decimals identically across the pair. Name the two evidence sources individually. The period describes the agreed settlement cohort. Include payments arriving after period-end only if they belong to that cohort and record their dates in the supporting evidence. Preserve the original exports privately alongside the field mapping. A protocol-native export still needs an adapter and a human-checked mapping.

Each row has a stable entry ID, a settlement reference shared by the two sources, and signed raw asset units as a decimal string. Use null when a reference is missing. Preserve reversals as signed entries with their own IDs. Use separate statements for different assets, beneficiaries or program versions. A matching number without a common reference remains unresolved. Converted estimates, trader rebates, ordinary referrals, points and fee-share estimates do not count as credited or received amounts.

The example shows 7.50 demo USDC credited and 6.00 received. Batch A matches. Batch B has 1.50 unaccounted for. The report lists gaps even when they offset in aggregate. Exit 0 means all references and amounts match across the supplied records, 2 means review or no entries, and 1 means invalid inputs. A match checks the arithmetic and references only. Timing, eligibility, source authenticity and whether the balance is due require the participant’s evidence.

## Acceptance record

Capture the anonymized participant or team, program/version, cohort, fee configuration effective during the period, consented source descriptions, mapping or unresolved fields, per-batch differences, date of the builder’s independent reproduction, and its acceptance or correction. Paid means a setup payment actually cleared. For feasibility or pricing, see [integration service](INTEGRATION-SERVICE.md).

## Intake

The public Board accepts a project, program, reply channel and reconciliation question. The owner can review the private integration_requests table in the Site database. There is no public list or attachment upload. The service uses a single indexed insert per new request, limits accepted requests to 25 per UTC day and performs no database reads on browsing the Board. On ambiguous delivery the form reuses its request ID. No automatic mail or X outreach is configured.
