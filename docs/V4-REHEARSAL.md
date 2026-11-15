# Isolated v4 testnet rehearsal

This is a separate fixture for Robinhood Chain testnet (46630). It does not use or replace the working NectarCurve, builder-code router, or registry. No canonical PoolManager is assumed.

## What it does

- Deploys the pinned v4 PoolManager, test ERC20, upstream test swap/liquidity routers, and a dedicated CREATE2 factory.
- Mines the actual hook address flags and deploys NectarHook without code injection.
- Initializes directly from OWNER, verifies control, and posts buy 0.25%, sell 0.05%, notice seven days.
- Sets LP fee 0.3% and hook fee 1%. Both fees apply; the exact effective fee depends on swap direction and rounding.
- Supplies approximately 0.001 test ETH and matching test tokens as full-range liquidity.
- Buys with 0.00001 test ETH, sells 0.000001 test tokens, and pays the carrier.
- Simulation asserts attribution, exact buy credit, positive sell credit, payout, cleared allowances, no router token residue, and hook accounting including the retained 1 wei.

**These are unrestricted upstream TEST routers. Liquidity in this fixture must be considered disposable; it is not protected as a production LP position. Do not use real assets.** Test-token supply has no value. Every run deploys a new fixture.

## 1. Get the code

From your existing repository, with a clean working tree:

```bash
cd ~/nectar
git status --short
git fetch origin
git switch --track origin/codex/v4-rehearsal
git submodule update --init --recursive
forge test
```

If this branch already exists locally, use `git switch codex/v4-rehearsal` instead. If git status shows edits, preserve them before switching; do not reset them.

## 2. Simulate (no transactions sent)

Keep your existing private Alchemy endpoint in RPC. Do not share it or your keystore password.

```bash
export OWNER=0xe58CfA2a58975bc0ceB9fd2F316574C40DC550e6
export CARRIER=0x05E09b56eC91620f9bAB354C573712e446F8eB11
cast chain-id --rpc-url "$RPC"
forge script script/V4Rehearsal.s.sol:V4Rehearsal \
  --rpc-url "$RPC" --account nectar-owner --sender "$OWNER" -vv
```

Expected chain: 46630. Expected final log: PASS: buy, sell, claim, accounting. Check the estimated gas cost and owner balance; the 0.001 ETH guard excludes gas and the extra 0.00001 ETH buy. Keep at least 0.002 test ETH available for this exercise, and use the actual estimate.

## 3. Broadcast only after simulation succeeds

```bash
forge script script/V4Rehearsal.s.sol:V4Rehearsal \
  --rpc-url "$RPC" --account nectar-owner --sender "$OWNER" --broadcast --slow -vv
```

Enter the local keystore password. Save the printed public addresses and transaction receipts. A simulation PASS is not independent proof of the later broadcast. After broadcast, verify the receipts and live state before labeling the hook integration passed. If a transaction fails, stop and inspect the broadcast log; do not blindly rerun and deploy another fixture.

## 4. Read back after broadcast

Use the printed NectarHook address (not the existing curve):

```bash
read -rp "New NectarHook address: " HOOK
cast call "$HOOK" "nectarOwed(address,address)(uint256)" \
  0x0000000000000000000000000000000000000000 "$CARRIER" --rpc-url "$RPC"
cast call "$HOOK" "nectarOutstanding(address)(uint256)" \
  0x0000000000000000000000000000000000000000 --rpc-url "$RPC"
cast call "$HOOK" "creatorOutstanding()(uint256)" --rpc-url "$RPC"
cast balance "$HOOK" --rpc-url "$RPC"
```

Expected: claimable 0, carrier outstanding 1 wei, balance equals creator outstanding plus 1 wei. Use a common block number for a formal accounting snapshot. The carrier transfer should also match the printed payout in the claim receipt/trace.

## Coverage boundary

The existing hook suite covers exact input/output both ways, wrapped partial-fill errors, native-quote restrictions, fee bounds, control handover, and notice rules. The new rehearsal test runs the actual deployment script and its CREATE2 deployment, plus wrong-chain, missing-carrier, and funding guards.

This demo attributes a carrier through hookData. It does not claim that the existing NectarRouter8021 curve router routes v4 pools. v4 builder-code routing is a separate integration.
