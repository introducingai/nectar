# Response to the 13 November 2026 review

Contract changes made against `docs/REVIEW-2026-11-13.md`. 50 tests pass on the
pinned toolchain below. Still unaudited; nothing is deployed.

## Pinned toolchain

| Part | Version |
| --- | --- |
| Foundry | 1.5.1-stable |
| Solidity | 0.8.26, `via_ir`, 10,000 optimizer runs, `evm_version = cancun` |
| forge-std | `15b2df92a05d4d2f76a06653872fefb287e0e01c` (submodule) |
| v4-core | `bea7f6d1c11cd5dc4f0d5151ffa37a1c239feee6` (submodule, nested submodules as pinned by v4-core) |

`.github/workflows/contracts.yml` runs `forge test` on every push and pull
request. It has not run yet: it was written without access to GitHub Actions.

## Findings

| # | Finding | Action | Test |
| --- | --- | --- | --- |
| 1 | Initialiser becomes controller | Two-step handover: `offerCreator` then `acceptCreator`. Fees are now kept per pool and follow the handover. Only the creator can claim them. | `test_initialiserHandsControlToTheIntendedOwner`, `test_nobodyCanAcceptWithoutAnOffer` |
| 2 | Hook fee is additive to the LP fee | Documented as such in the contract and README. New `feesOf(key)` reports hook fee, LP fee and whether the LP fee is dynamic. | `test_hookFeeIsAddedToTheLpFee` |
| 3 | Dependencies unpinned | Submodules at fixed commits, CI workflow, versions listed above. | CI |
| 4 | Partial fills charge the requested input | When ETH is the named side the swap must fill completely or it reverts with `PartialFill`. When ETH is the other side the fee follows executed ETH. | `test_partialFillRevertsWhenEthIsTheNamedSide`, `test_partialFillChargesOnlyWhatTradedWhenEthIsTheOtherSide`, `test_fullFillStillWorksWithAPriceLimitSet` |
| 5 | Fee bounds and narrowing casts | Hook fee must be 1 to 100,000 pips; curve fee at most 1,000,000. Manager must have code. `SafeCast.toInt128` on fee deltas. Deploy script validates before casting. | `test_constructorRefusesBadConfig`, `test_curveRefusesFeeAboveOneHundredPercent` |
| 6 | Malformed 32-byte hookData reverts | A word with bits above the address is treated as no carrier. | `test_dirtyAddressWordMeansNoCarrierAndNoRevert` |
| 9 | One-unit retention described as "warm" | Wording corrected: it keeps the stored value non-zero; it has nothing to do with warm or cold access. Dust exception documented in `INectar`. | `test_slotStaysNonZeroAfterClaim` |
| 10 | Batch claim is all-or-nothing | Added `claimManyBestEffort`, which reports per-source success. `claimMany` unchanged. | `test_bestEffortClaimSkipsAFailingSourceAndSaysSo` |

## Why partial fills revert instead of being charged pro rata

A v4 hook can adjust the specified amount only before the swap, when the fill
is unknown, and can adjust only the unspecified amount after it. So a fee
taken in ETH on an exact-input ETH swap cannot be trimmed to the executed
amount afterwards without leaving the hook holding a balance it has no way to
hand back through the swap. Rejecting the partial fill keeps the rule simple:
the hook never keeps a fee on ETH that did not trade. The cost: a swap that
names ETH and sets a price limit it cannot fill inside now reverts.

## Not changed

| # | Finding | Why |
| --- | --- | --- |
| 1, in part | A factory that knows nothing about Nectar still ends up as controller with no way to hand over | Needs a design decision: signed initialisation policy, or an allow-list of factories. The handover covers factories that can make one call. |
| 7 | Units when quote and payout assets differ | Both reference markets settle in the quote asset. Restricting v1 to same-asset settlement should be written into the standard text. |
| 8 | Router is an example adapter | Agreed. It is a demonstration of the ERC-8021 link, not a general router. |
| 11 | `NectarPaid.trader` is often a router | Agreed. The field is unreliable for user counts; an attribution design is separate work. |
| 12 | Bounty at most fee is not a universal wash-proof | Agreed. A creator trading their own pool recaptures the creator share. Not addressable in the contract. |

## Consequences for anything already written down

- The hook's bytecode changed, so its mined address changed. Earlier predicted
  hook addresses are void.
- `creatorOwed` is keyed by pool id, and `claimCreator` takes a pool key.
- The board still says "40 tests" and should show total fees per market.
