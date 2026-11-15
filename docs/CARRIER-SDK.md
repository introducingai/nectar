# Carrier SDK v0.1

A dependency-free JavaScript ESM module for Node 22+ and modern browsers. Import `sdk/carrier.mjs` directly. This is a repository SDK, not a published npm package.

## Run the deployed v4 example

```bash
cd ~/nectar
git fetch origin
git switch --track origin/codex/carrier-sdk
git submodule update --init --recursive
node --version
export CARRIER=0x05E09b56eC91620f9bAB354C573712e446F8eB11
# Reuse RPC from your earlier testnet session. If unset:
# read -rsp 'Testnet RPC URL: ' RPC; echo; export RPC
node examples/carrier-agent.mjs
```

If git reports local edits, preserve them before switching. If the branch already exists, use `git switch codex/carrier-sdk`. No private key, keystore password, wallet connection, new deployment, or payment is needed. The example performs one snapshot and exits; it does not poll. It prints public addresses, terms, fee metadata, a credit estimate, v4 hookData and an unsigned claim request. Bigints are serialized as decimal strings in the report; convert back to bigint for wallet libraries.

Expected initial terms: buy 2500 pips, sell 500 pips, seven-day notice. The rehearsal has a 10000-pip hook fee and 3000-pip LP fee. Values are read at runtime and may change.

To inspect credits in a recent block range, optionally set `FROM_BLOCK` before running. The range must end at the current snapshot and span no more than 2001 blocks; omit it for a plain snapshot. Use `readCredits` with an older offer's block to examine historical ranges. Reorganizations can change recent logs: reread ranges and deduplicate by transaction hash and log index if persisting them.

## Integrate

```js
import {
  createRpc, readOffer, hookData, prepareClaim, estimateCredit
} from './sdk/carrier.mjs';
import {V4_TESTNET} from './sdk/testnet.mjs';
const rpc = createRpc(process.env.RPC);
const offer = await readOffer(rpc, {...V4_TESTNET, carrier: process.env.CARRIER});
const attribution = hookData(offer.carrier);
const claim = prepareClaim({...offer});
```

- `readOffer(rpc, config)`: chain guard, code presence, fresh block, active/pending terms, payout token, and source-wide carrier claimable at the same block. Code presence is not a contract authenticity check. Use trusted deployment configurations. A zero-rate unknown market is not proof of initialization.
- `readHookFees(rpc, offer, key)`: separate hook and LP rates; dynamic LP fee is `null`, never zero. **The supplied PoolKey must be verified against the offer's market ID by the integrator.** The hook's `feesOf` echoes the key's LP fee and does not verify pool existence. The included testnet key/ID comes from the rehearsal. This helper does not hash PoolKeys or verify manager bytecode.
- `hookData(carrier)`: exactly one ABI-encoded nonzero carrier address, for a compatible Nectar v4 router. The existing NectarRouter8021 routes the curve only; this module does not supply a production v4 swap router.
- `builderSuffix(code)` / `appendBuilderCode(data, code)`: one printable ASCII code using the schema-0 subset accepted by the deployed curve router. Register that code and verify its payout address first. Unknown codes earn nothing. Never append twice to already-suffixed calldata.
- `prepareCurveTrade(...)`: unsigned buy/sell request for NectarRouter8021, with required positive amount and minOut. Buy amount is native wei; sell amount is raw curve-token units. Sell requires allowance to the router. Obtain minOut from an independent execution quote and your slippage policy. This function does not quote, approve, simulate or broadcast.
- `prepareClaim(...)`: unsigned claim request. Anyone may submit it, but funds always go to the encoded carrier. Claimable is across the whole source/token, not one market. Gas is the caller's expense; reread and simulate before deciding whether a claim is worthwhile.
- `estimateCredit(...)`: integer, fee-capped gross credit from **executed quote-asset notional**. It is not a swap quote or promised payout. Reference accounting retains 1 raw token unit on the carrier's first-ever credit; later credits are fully incremental. V4 ETH-specified swaps must fully fill, while ETH-unspecified swaps can fill partially; requested token amount is not ETH notional.
- `readCredits(...)`: bounded NectarPaid event history for one source, market and carrier. Actual credits are separate from claimable, which drops after a claim. Sum amounts per payout token. Retained dust is excluded from claimable but included in gross credited events.

## Routing policy

The example intentionally reports “Needs an execution quote before routing.” A bounty alone cannot establish a good route. Compare the user's executable output after LP/hook fees, gas, price impact and frontend fees. Nominal 1% + 0.3% is not an exact effective execution rate. Honor pending cuts, deadlines and slippage bounds; terms can change after the read. Simulate the exact transaction and verify chain, destination, calldata and value with your signer before submission.

The shipped fixture uses a dedicated test PoolManager, test tokens and unrestricted upstream test routers. It is disposable infrastructure, not a production liquidity venue. No keys or RPC URLs are logged or persisted by the SDK.

## Validation

`node --test scripts/carrier-sdk.test.mjs` runs RPC fixtures, attribution/claim vectors, fee rounding/caps, dynamic-fee behavior, bounded credit history, chain/freshness guards and endpoint redaction. `npm test` automatically includes these tests in the existing board CI job. Solidity conformance tests independently anchor selectors and event topics to the contracts. Live execution of this example requires the user's private testnet RPC; fixture tests are not an independent live-chain verification.
