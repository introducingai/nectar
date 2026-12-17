# Nectar: audit package

Prepared 17 December 2026 for an independent security audit. Nothing here is
an audit result. The only reviews so far are the team's own
([13 Nov review](REVIEW-2026-11-13.md),
[17 Dec self-review](SECURITY-SELF-REVIEW-2026-12-17.md)).

## What Nectar is

An on-chain standard (`INectar`) by which a market posts what it pays whoever
routes a trade to it (the carrier), as pips of the trade's notional. The bounty
is carved out of a fee the market already charges, so the trader's price is the
same with or without a carrier. Rate cuts wait out a posted notice; raises
apply at once. The main production target is `NectarHook`, a Uniswap v4 hook
that turns every pool created with it into a Nectar market.

## Freeze

- Repository: `introducingai/nectar`
- Commit: the merge commit of the PR that adds this file (fill in before
  sending; no code changes after that without telling the auditor).
- Toolchain: Foundry 1.5.x, solc 0.8.26 pinned, `via_ir = true`, EVM `cancun`.
- Target chains: Robinhood Chain (Arbitrum Orbit) first; any EVM chain with a
  Uniswap v4 PoolManager.

## Scope

| File | nSLOC | Notes |
| --- | ---: | --- |
| `src/INectar.sol` | 26 | Interface and the v1 units rule |
| `src/NectarBase.sol` | 81 | Terms, notice period, accrual, claim |
| `src/v4/NectarHook.sol` | 235 | v4 hook: fee, bounty, pool control, ETH or ERC-20 quote |
| `src/v4/NectarGuardedBuy.sol` | 47 | Fixed-pool buy adapter with minimum output and deadline |
| `src/v4/NectarGuardedSell.sol` | 50 | Fixed-pool sell adapter |
| `src/NectarRouter8021.sol` | 28 | ERC-8021 builder code to carrier |
| `src/lib/Suffix8021.sol` | 21 | ERC-8021 schema 0 suffix parser |
| `src/examples/AttestedCodeRegistry.sol` | 131 | Builder-code registry with signed attestations |
| `src/NectarClaimer.sol` | 34 | Batch claim helper, holds no funds |
| **Total** | **653** | |

Out of scope: `src/examples/NectarCurve.sol` (128 nSLOC, a bonding-curve test
fixture; bring it in only if it will be deployed with real funds),
`src/examples/SimpleCodeRegistry.sol` (testnet only), `script/`, `sdk/`,
`public/`. The deploy script's guards (`script/Deploy.s.sol`) are worth a quick
look because they stop unsafe production deploys.

External dependencies: Uniswap v4-core (PoolManager, types, libraries),
OpenZeppelin 5.0.2 (`EIP712`, `ECDSA`), both as git submodules.

## Actors and trust

| Actor | Can | Cannot |
| --- | --- | --- |
| Launcher (immutable, per hook) | Create pools on the hook and name each pool's creator | Change fees, take funds, or touch a pool after creating it |
| Pool creator | Post terms for its pool (bounty up to the hook fee), claim its fee share, hand control on in two steps | Change the hook fee, take carriers' balances |
| Carrier | Be named in `hookData`; claim its balance (anyone can trigger the claim, funds go to the carrier) | Change the trader's price |
| Trader / router | Swap with or without a carrier | Avoid the hook fee except below the rounding threshold |
| Registry admin | Revoke a code, rotate the attester, hand admin on in two steps | Point a code's payout anywhere |
| Registry attester | Sign who may register a code | Change a code after it is registered |

The hook has no owner, no pause, no upgrade and no sweep. Fee level, quote
asset, launcher and PoolManager are immutable.

## Threat model

What an attacker would want, and what is meant to stop it:

1. **Take a token's pool first** (set its price, collect its fees). Pools can be
   created only through `createPool`; a direct `PoolManager.initialize` reverts
   in `afterInitialize`. With a launcher set, only the launcher can call
   `createPool`.
2. **Drain the hook** through claims or accounting drift. The hook holds exactly
   `creatorOutstanding + nectarOutstanding(quote)` of the quote (plus anything
   donated). Claims update state before paying.
3. **Charge or credit on swaps that did not happen.** When the quote is the
   specified side the fee is taken in `beforeSwap`; `afterSwap` then requires a
   complete fill (`PartialFill`). When it is the unspecified side the fee
   follows the executed amount.
4. **Make carriers change the trader's price.** The fee is the same whether or
   not a carrier is named; the bounty only splits it.
5. **Block swaps through attribution.** Malformed `hookData` means "no
   carrier" and never reverts.
6. **Cut a bounty without notice.** Any lowered field, including a shorter
   notice, waits out the notice in force.
7. **Squat a builder code** and collect a frontend's bounties.
   `AttestedCodeRegistry` requires the attester's signature over code, holder,
   payout, nonce and deadline.
8. **Steal through the guarded adapters.** They accept callbacks only from the
   PoolManager during their own unlock, pull only from the caller, enforce
   minimum output and deadline, and reject fee-on-transfer tokens.

## Invariants

Pinned by tests (unit, fuzz, invariant runs):

- Hook solvency: quote balance of the hook equals
  `creatorOutstanding + nectarOutstanding(quote)` after any sequence of swaps
  and claims, for native ETH and for WETH on either side.
- Per trade, bounty ≤ fee.
- Same trader deltas with and without a carrier.
- A raise applies now; any cut waits out the notice; a later cut resets the wait.
- A quote-specified swap fills completely or reverts.
- Only `createPool` creates pools; only the launcher may call it when set.
- Creator and code-holder changes happen only in two steps.

## Known issues and accepted risks

Please don't report these as findings unless you see a consequence we missed.

- **Open mode is squattable.** A hook deployed with no launcher keeps
  first-come pool creation. Testnet only; the deploy script refuses it
  elsewhere.
- **Dust swaps pay no fee.** Fees round down: below `1e6 / feePips` units of the
  quote (under 100 wei at 1%) a swap pays nothing.
- **One unit per (token, carrier) is never paid out**, to keep the storage slot
  warm-priced. `nectarOwed` reports the claimable amount.
- **Self-carrier rebate.** A trader can name itself carrier and keep the bounty
  as a discount; a creator trading its own pool recaptures its share. Economic,
  by design: the creator chooses the rate.
- **`NectarPaid.trader` is the swap caller** (usually a router), not the end user.
- **Unsupported quote tokens.** Fee-on-transfer, rebasing and blocklisting
  tokens break the accounting. The quote is chosen once by the deployer.
- **A creator that cannot receive the quote** (for example a contract without
  `receive`) cannot claim; it can hand control to an address that can.
- **Registry trust.** The attester decides who gets a code; the admin can revoke
  one. Both should be a multisig or timelock on mainnet.
- **The hook fee is added to the LP fee**; `feesOf` reports both.
- **Guarded adapters are native-ETH only.**

## Areas we'd like extra attention on

- `toBeforeSwapDelta` and `afterSwap` return deltas, especially the partial-fill
  check, when the quote is currency1 (ERC-20 quote sorting after the token).
- Sign and cast handling in `beforeSwap` / `afterSwap` (`int128`, `SafeCast`).
- `manager.take` inside swap callbacks and settlement in every swap shape.
- ERC-20 payout path in `_send` and reentrancy through a quote token's hooks.
- EIP-712 domain, replay after revoke, and code validation in
  `AttestedCodeRegistry`.

## Tests and coverage

```
forge build
forge test              # 96 tests, 166 runs
forge coverage --ir-minimum --report summary --no-match-coverage "(^test/|^script/|^lib/)"
```

Coverage on 17 December 2026 (`--ir-minimum`, so branch figures are
approximate):

| File | Lines | Statements | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| `NectarBase.sol` | 100% | 96.7% | 77.8% | 100% |
| `NectarHook.sol` | 100% | 97.8% | 83.3% | 100% |
| `AttestedCodeRegistry.sol` | 100% | 94.5% | 61.5% | 100% |
| `NectarGuardedBuy.sol` | 92.9% | 91.8% | 50.0% | 75.0% |
| `NectarGuardedSell.sol` | 96.3% | 94.8% | 77.8% | 75.0% |
| `NectarRouter8021.sol` | 100% | 100% | 100% | 100% |
| `Suffix8021.sol` | 100% | 90.9% | 60.0% | 100% |
| `NectarClaimer.sol` | 100% | 100% | 100% | 100% |
| All of `src/` (incl. examples) | 97.0% | 93.9% | 68.7% | 93.8% |

Invariant suite runs with `fail_on_revert = true` (12,000 calls per invariant).
CI: GitHub Actions `contracts.yml` runs `forge build` and `forge test` on every
pull request.

## Deployments

- Testnet (chain 46630): the hook at `0x3dB4388C5eFc84fd2Ab3d9C570F168966a7bd0CC`
  runs code from before 17 December and should not be read as the audited
  version. See [TESTNET-REDEPLOY.md](TESTNET-REDEPLOY.md) for the redeploy.
- Mainnet: none.
