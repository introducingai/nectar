# First Nectar testnet payment
Use Ubuntu/WSL or Git Bash, not PowerShell. No mainnet funds. Commands require git, Foundry v1.5.1 and access to this private repository. Install Foundry using https://getfoundry.sh/introduction/installation/ then run foundryup --install v1.5.1.

## 1. Get the merged code
```bash
git clone --recurse-submodules https://github.com/introducingai/nectar.git
cd nectar
git submodule update --init --recursive
forge --version
forge test
```
If already cloned, use git pull --ff-only then update submodules. Stop on failed tests.

## 2. Accounts
Create three fresh testnet-only accounts in your wallet: owner, trader, carrier. Import OWNER and TRADER into encrypted Foundry keystores. Enter private keys ONLY in the local interactive prompt:
```bash
cast wallet import nectar-owner --interactive
cast wallet import nectar-trader --interactive
OWNER=$(cast wallet address --account nectar-owner)
TRADER=$(cast wallet address --account nectar-trader)
read -rp "Carrier PUBLIC address: " CARRIER
export RPC=https://rpc.testnet.chain.robinhood.com
test "$(cast chain-id --rpc-url "$RPC")" = 46630 || { echo "Wrong network or RPC failure"; exit 1; }
ZERO=0x0000000000000000000000000000000000000000
MARKET=0x0000000000000000000000000000000000000000000000000000000000000000
```
Keep this terminal open. Fund owner and trader with faucet test ETH at https://faucet.testnet.chain.robinhood.com/ . Aim for 0.005 test ETH each; actual deployment gas can vary. Carrier needs no gas because trader will trigger its claim.
```bash
cast balance "$OWNER" --ether --rpc-url "$RPC"
cast balance "$TRADER" --ether --rpc-url "$RPC"
```

## 3. Simulate, then deploy the reference set (no hook)
Explicit settings prevent accidental inherited configuration:
```bash
export POOL_MANAGER="$ZERO"
export LOCAL_MANAGER=false
export CODE_REGISTRY="$ZERO"
export HOOK_FEE_PIPS=10000
forge script script/Deploy.s.sol --rpc-url "$RPC" --account nectar-owner --sender "$OWNER"
```
Stop if simulation fails. If successful:
```bash
forge script script/Deploy.s.sol --rpc-url "$RPC" --account nectar-owner --sender "$OWNER" --broadcast
```
Save transaction hashes and the printed NectarCurve address. Do not use old predicted addresses. Hook and PoolManager should be zero.
```bash
read -rp "Deployed NectarCurve PUBLIC address: " CURVE
cast code "$CURVE" --rpc-url "$RPC"
cast call "$CURVE" "creator()(address)" --rpc-url "$RPC"
cast call "$CURVE" "nectarTerms(bytes32)((uint24,uint24,uint32))" "$MARKET" --rpc-url "$RPC"
```
Require nonempty code, creator equal to OWNER and terms (2500,500,604800).

## 4. Simulate and buy 0.001 test ETH
A simulation returns token output. Use 99% of that output as the minimum; Python 3 is required for the integer calculation.
```bash
QUOTE=$(cast call "$CURVE" "buy(address,uint256,address)(uint256)" "$TRADER" 0 "$CARRIER" --from "$TRADER" --value 0.001ether --rpc-url "$RPC" | awk '{print $1}')
MIN_OUT=$(python3 -c 'import sys; print(int(sys.argv[1])*99//100)' "$QUOTE")
cast send "$CURVE" "buy(address,uint256,address)" "$TRADER" "$MIN_OUT" "$CARRIER" --value 0.001ether --account nectar-trader --rpc-url "$RPC"
cast call "$CURVE" "nectarOwed(address,address)(uint256)" "$ZERO" "$CARRIER" --rpc-url "$RPC"
```
For a new carrier and untouched terms, expected claimable credit is 2499999999999 wei: 0.25% of 0.001 ETH minus retained 1 wei. Stop if different.

## 5. Claim to the carrier using the trader
Record carrier balance before and after. Carrier pays no gas.
```bash
cast balance "$CARRIER" --rpc-url "$RPC"
cast send "$CURVE" "claimNectar(address,address)" "$ZERO" "$CARRIER" --account nectar-trader --rpc-url "$RPC"
cast balance "$CARRIER" --rpc-url "$RPC"
cast call "$CURVE" "nectarOwed(address,address)(uint256)" "$ZERO" "$CARRIER" --rpc-url "$RPC"
```
Balance increase must be 2499999999999 wei and remaining claimable must be zero. This proves the first payment loop.

## 6. Sell half the tokens
```bash
BAL=$(cast call "$CURVE" "balanceOf(address)(uint256)" "$TRADER" --rpc-url "$RPC" | awk '{print $1}')
SELL=$(python3 -c 'import sys; print(int(sys.argv[1])//2)' "$BAL")
QUOTE=$(cast call "$CURVE" "sell(uint256,uint256,address,address)(uint256)" "$SELL" 0 "$TRADER" "$CARRIER" --from "$TRADER" --rpc-url "$RPC" | awk '{print $1}')
MIN_OUT=$(python3 -c 'import sys; print(int(sys.argv[1])*99//100)' "$QUOTE")
cast send "$CURVE" "sell(uint256,uint256,address,address)" "$SELL" "$MIN_OUT" "$TRADER" "$CARRIER" --account nectar-trader --rpc-url "$RPC"
cast call "$CURVE" "nectarOwed(address,address)(uint256)" "$ZERO" "$CARRIER" --rpc-url "$RPC"
```
Reconcile credit against Trade event ethNotional: floor(grossETH*500/1000000). The 1-wei retention already exists, so it is not subtracted again.

## Send back
Public contract addresses, owner/trader/carrier PUBLIC addresses and deployment/buy/claim/sell transaction hashes. No keys, seed phrases, passwords or keystore files.

## Remaining tests
The default notice is seven days: do not expect an immediate cut. Validate boundary behavior locally using the pinned suite; a separate short-notice fixture can follow. v4 pool setup and partial-fill tests follow only after PoolManager identity is independently verified. No hook was deployed by this walkthrough.

Prepared from merged source; commands have not been executed against a funded wallet by this assistant.
