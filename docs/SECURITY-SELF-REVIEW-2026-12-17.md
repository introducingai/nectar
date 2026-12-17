# Security self-review — 17 December 2026

Scope: `src/` at main `56375f5` plus this branch. Reviewed by the same team that
writes the code, with an AI assistant. **This is not an independent audit.** An
external audit of `NectarBase` and `NectarHook` remains a mainnet release gate.

Toolchain: Foundry 1.5.1, solc 0.8.26 (pinned). `forge test`: 74 tests, 122
runs (the guarded suites inherit the hook suite), all passing. Invariant suite
now runs with `fail_on_revert = true`: 12,000 calls per invariant, 0 reverts.

## Findings

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| 1 | High | **Pool squatting and stuck control.** `afterInitialize` made whoever called `PoolManager.initialize` the pool's creator. Anyone could take the canonical pool for a token first (setting its price, terms and collecting its fees), and a router or factory that cannot call `offerCreator` locked the pool's fees permanently. | **Fixed.** Pools are created only through `createPool(key, price, creator)`, which names the creator. A direct `initialize` reverts (`InitializeThroughHook`). An immutable `launcher` set at deploy restricts pool creation to one address; `Deploy.s.sol` refuses an open hook off testnets. Tests: `test_directInitialiseIsRefused`, `test_createPoolNamesTheCreatorNotTheCaller`, `test_launcherModeBlocksSquatters`, `test_createPoolRefusesNoCreatorOrAnotherHook`, `DeployGuard`. |
| 2 | Medium | **Open mode still allows squatting.** A hook deployed with no launcher keeps first-come pool creation. | By design for testnets; documented in the contract and README; deploy script blocks it off testnets unless `ALLOW_OPEN_POOLS=true`. |
| 3 | Medium | **Units undefined across assets** (13 Nov review, finding 7). | **Fixed in the standard text:** `INectar` now requires v1 bounties to be paid in the notional's quote asset, rounded down. |
| 4 | Medium | **Test-only registry lets anyone claim any builder code.** `SimpleCodeRegistry` is first-come, so a squatter can register a frontend's code and receive its bounties through `NectarRouter8021`. | Labelled testnet-only. A production deployment must point at an authenticated ERC-8021 registry. |
| 5 | Low | **Deploy script could deploy a local PoolManager on any chain** and skip the launcher check while doing so. | **Fixed:** `LOCAL_MANAGER` is refused off test chains and the launcher check runs with it. |
| 6 | Low | **Dynamic-fee pools get a zero LP fee.** The hook never sets a dynamic LP fee, so a pool created with the dynamic flag charges only the hook fee. `feesOf` already reports this. | Informational. |
| 7 | Low | **Dust swaps pay no hook fee.** Fees round down, so a swap below `1e6 / feePips` wei of ETH pays nothing (under 100 wei at 1%). | Informational; gas makes it irrelevant. |
| 8 | Low | **ETH sent straight to the hook is stuck.** `receive()` accepts any ETH and there is no sweep (there is deliberately no admin). | Informational. |
| 9 | Info | `NectarPaid.trader` is the swap caller (usually a router), not the end user. | Known since the 13 Nov review. |
| 10 | Info | A trader can name themselves as carrier and take the bounty as a discount; a creator trading their own pool recaptures the creator share. | Known; economic, not a contract bug. |

## Checked and found sound

- **Notice rules** (`NectarBase._postNectar`): matured changes roll before comparison; any lowered field, including a shorter notice, waits the notice in force; a later cut resets the wait. Fuzzed.
- **Accounting**: claims update state before sending; one-unit retention documented; per-token outstanding totals match the hook's ETH balance under random swaps and claims (fuzzed). Reentering `claimNectar` from a carrier's `receive` pays nothing more.
- **Hook fee path**: the fee is taken with `manager.take` and offset by the returned delta in both before- and after-swap paths; exact-input and exact-output, both directions; partial fills revert when ETH is the named side; `toInt128` is checked; malformed `hookData` means no carrier.
- **Self-call behaviour**: PoolManager skips a hook's callbacks when the hook itself calls it, so `createPool` checks the native quote and hook address itself before initialising (a first draft of this fix relied on `afterInitialize` and the test suite caught it).
- **Guarded adapters**: callbacks accept only the PoolManager during the adapter's own unlock; full-fill and minimum-output checks; fee-on-transfer tokens rejected by the settle check; sells pull only from the caller.
- **Claimer**: holds no funds and needs no permissions; best-effort variant reports failures.

## Consequences

- The hook constructor now takes `(manager, feePips, launcher)`, so its bytecode and mined address change. The testnet hook at `0x3dB4…bd0CC` and the guarded adapters run the previous code; redeploy before showing the new pool flow on testnet.
- Integrators create pools with `hook.createPool` instead of `PoolManager.initialize`.
