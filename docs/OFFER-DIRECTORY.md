# Offer directory foundation

The read-only directory extends sdk/carrier.mjs. Run:

```bash
RPC="$RPC" CARRIER="$CARRIER" node examples/offer-directory.mjs
```

Use a local HTTPS RPC and a public nonzero carrier address. No signer or transaction is used. Output schema 1 serializes bigint quantities as decimal strings; rates are pips of quote-asset notional and balances are raw asset units. This command reads only the configured Robinhood testnet rehearsal entry.

Each row carries environment, source evidence, evidence level, eligibility, settlement and a pinned-block snapshot. An observed row means the SDK reads passed, not code audit, verified production venue, best execution or proof of demand. A failed source has status unavailable and no snapshot. The command exits nonzero if any row is unavailable. Re-run to refresh; output is not a persistent index.

The seed is operator-reported testnet evidence. No external or mainnet offers have been independently verified or added. External adapters must specify deployment/version identity, source and checked time, payout asset, eligibility, fee-share versus notional units, actual notice/mutability and claim path. Unknown fields stay unknown. The generic native reader rejects external records rather than manufacturing native guarantees.

The [public Board](https://nectar-board.z3c4.chatgpt.site/#integrations) includes a dated native rehearsal and referenced terms for QFEX, Fomo and Zora. QFEX’s offline configuration adapter reads its configured fee share. The [payout pilot](PAYOUT-PILOT.md) defines the independent evidence needed for settlement. Hosted indexing, reorg rollback, notifications and bytecode verification remain future work. See INTEGRATION-SERVICE.md and TOKEN-DESIGN.md for the commercial and token proposals.
