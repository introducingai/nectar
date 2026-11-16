# Guarded sell testnet runbook

Separate adapter; existing guarded buy remains unchanged. Chain 46630 only, fixed native ETH / TEST rehearsal pool. Unaudited.

## Deploy

Use the existing private RPC environment variable and local encrypted owner keystore. Never paste private keys or keystore passwords into chat.

```bash
cd ~/nectar
git fetch origin
git switch --track origin/codex/guarded-sell
git submodule update --init --recursive
export OWNER=0xe58CfA2a58975bc0ceB9fd2F316574C40DC550e6
forge script script/DeployGuardedSell.s.sol:DeployGuardedSell \
  --rpc-url "$RPC" --account nectar-owner --sender "$OWNER"
```

Check chain 46630 and a successful simulation. Repeat with `--broadcast --slow` to deploy. Record the actual deployed adapter address, not a previous prediction.

## Small sell

Set SELL_ADAPTER from the successful deployment receipt. Set TRADER and CARRIER to your public addresses. Check token balance before choosing AMOUNT (raw token units); for the existing rehearsal, 1000000000000 raw units is a small starting amount, if available.

```bash
TOKEN=0x4a71693f45b6A206389e0E847002f4eCFAc6cCC5
AMOUNT=1000000000000
cast call "$TOKEN" 'balanceOf(address)(uint256)' "$TRADER" --rpc-url "$RPC"
cast send "$TOKEN" 'approve(address,uint256)' "$SELL_ADAPTER" "$AMOUNT" \
  --account nectar-trader --rpc-url "$RPC"
```

Approval is an on-chain transaction. Approve only AMOUNT. Then obtain an output simulation, using a chain-derived five-minute deadline:

```bash
NOW=$(cast block latest --field timestamp --rpc-url "$RPC")
DEADLINE=$(( NOW + 300 ))
OUT=$(cast call "$SELL_ADAPTER" 'sell(uint256,uint256,uint256,address)(uint256)' \
  "$AMOUNT" 1 "$DEADLINE" "$CARRIER" --from "$TRADER" --rpc-url "$RPC" | awk '{print $1}')
MIN_OUT=$(python3 -c 'import sys; print(int(sys.argv[1])*995//1000)' "$OUT")
cast call "$SELL_ADAPTER" 'sell(uint256,uint256,uint256,address)(uint256)' \
  "$AMOUNT" "$MIN_OUT" "$DEADLINE" "$CARRIER" --from "$TRADER" --rpc-url "$RPC"
```

Stop if any command fails, output is zero or minimum rounds to zero. An impossible minimum must revert with TooLittleReceived; deadline 1 must revert with Expired. Obtain a fresh quote/deadline before sending the same sell arguments with `cast send`, account nectar-trader, and no ETH value.

Record carrier credit before/after and the transaction receipt. Claim through the hook using the previously tested claimNectar flow. Reconcile the hook at one block: held = creatorOutstanding + nectarOutstanding. After a full sell, verify trader-to-adapter allowance zero and adapter token/ETH balances zero. Trader ETH balance change includes transaction gas; do not compare it directly to output without adding gas cost.

The current board simulates buys only. Sell UI integration follows deployment and readback of this adapter. Fee-on-transfer, rebasing and malicious tokens are not supported; short settlement reverts. Rejecting ETH recipients revert the entire trade.
