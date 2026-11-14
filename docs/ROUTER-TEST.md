# Builder-code router test — Robinhood testnet 46630
This is the next manual integration test. No hook deployment is needed. Use the same Bash terminal and encrypted trader keystore as the completed curve test. Stop on any error; do not repeat a successful transaction. This guide is source-reviewed, not yet executed on testnet.

## 1. Restore public settings and verify chain
RPC is your Alchemy testnet URL, entered locally. Never commit it.
```bash
CURVE=0x76c0ff0b2bc0c14fb8a67f8e2c5f26856418ce76
ROUTER=0x46196e440185d9af1ec40cd8b5a3538f1b8736a2
REGISTRY=0xe3e0248badd6f60ad1a476b938121d9c2cd415cc
ZERO=0x0000000000000000000000000000000000000000
CARRIER=0x05E09b56eC91620f9bAB354C573712e446F8eB11
TRADER=$(cast wallet address --account nectar-trader)
cast chain-id --rpc-url "$RPC"
cast call "$ROUTER" "registry()(address)" --rpc-url "$RPC"
```
Require 46630 and registry equal to REGISTRY.

## 2. Register a unique builder code
The simple test registry is first-come and NOT suitable for production. Any account can register a code pointing to the carrier. Use a new code if taken.
```bash
CODE="nectar-test-$(date +%s)"
cast call "$REGISTRY" "payoutAddress(string)(address)" "$CODE" --rpc-url "$RPC"
```
Require zero address before writing:
```bash
cast send "$REGISTRY" "register(string,address)" "$CODE" "$CARRIER" --account nectar-trader --rpc-url "$RPC"
cast call "$REGISTRY" "payoutAddress(string)(address)" "$CODE" --rpc-url "$RPC"
```
Require carrier address.

## 3. Construct suffix and check attribution
```bash
SUFFIX=$(python3 - "$CODE" <<'PY'
import sys
b=sys.argv[1].encode('ascii')
assert 0 < len(b) <= 255 and b',' not in b
print(b.hex()+f'{len(b):02x}'+'00'+'80218021802180218021802180218021')
PY
)
BASE=$(cast calldata "buy(address,uint256)" "$CURVE" 0)
DATA="${BASE}${SUFFIX}"
cast call "$ROUTER" "carrierOf(bytes)(address)" "$DATA" --rpc-url "$RPC"
cast call "$ROUTER" "carrierOf(bytes)(address)" "$BASE" --rpc-url "$RPC"
```
Expect carrier for suffixed calldata, zero without suffix. These are read-only.

## 4. Quote, then buy through router with 0.0001 test ETH
```bash
QUOTE_RAW=$(cast call "$ROUTER" --data "$DATA" --from "$TRADER" --value 0.0001ether --rpc-url "$RPC")
MIN_OUT=$(python3 -c 'import sys; print(int(sys.argv[1],16)*99//100)' "$QUOTE_RAW")
BASE=$(cast calldata "buy(address,uint256)" "$CURVE" "$MIN_OUT")
DATA="${BASE}${SUFFIX}"
BEFORE=$(cast call "$CURVE" "nectarOwed(address,address)(uint256)" "$ZERO" "$CARRIER" --rpc-url "$RPC" | awk '{print $1}')
cast send "$ROUTER" --data "$DATA" --value 0.0001ether --account nectar-trader --rpc-url "$RPC"
AFTER=$(cast call "$CURVE" "nectarOwed(address,address)(uint256)" "$ZERO" "$CARRIER" --rpc-url "$RPC" | awk '{print $1}')
python3 -c 'import sys; print("New credit:",int(sys.argv[2])-int(sys.argv[1]),"wei")' "$BEFORE" "$AFTER"
```
Expect 250000000000 wei new credit if terms remain 2500 buy pips and the existing carrier retains its 1 wei. Verify token Transfer recipient is TRADER, not ROUTER. Send the registration and buy hashes back.

Then claim directly on the curve as before. Router sell requires approving the ROUTER for the exact test amount; do not use unlimited approval. That test follows receipt reconciliation.

## v4 integration gate
The current deployed reference set has NO NectarHook. Do not reuse a predicted address as a deployment.
1. Contract owner verifies testnet PoolManager source/version and chain identity, or chooses an isolated test-only PoolManager.
2. Deploy hook from pinned merged source; verify constructor manager, fee and permission bits.
3. Initialize native-ETH pool directly from the intended controller; add test liquidity.
4. Exercise all four swap modes, exact wrapped partial-fill reverts, malformed attribution, separate LP/hook fee accounting, carrier claims and two-step control handover.
5. Add the pool to the live directory only after receipts and identities reconcile.
A code-bearing address or successful owner() call alone does not establish PoolManager identity.
