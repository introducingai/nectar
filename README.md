# Review and hosted board

See [independent review](docs/REVIEW-2026-11-13.md) for findings, primary-source corrections and roadmap. Contracts were changed in response to that review; see [the response](docs/REVIEW-RESPONSE-2026-11-13.md). Not audited.

[Integration directory and pilot requests](https://nectar-board.z3c4.chatgpt.site/#integrations). Run `npm run check`, `npm test` and `npm run build` to validate the Board. The public pages serve without database queries. Only pilot intake writes to the private inbox.

Operators can [sign and verify exported payout reports offline with ML-DSA-65](docs/PAYOUT-SIGNATURES.md).

# Nectar

Posted carrier bounties for onchain markets. A market that implements `INectar`
publishes what it pays whoever routes a trade to it, and credits that carrier in
the same transaction. The bounty comes out of the market's own fee, so on a
given market the trader's price is the same with or without a carrier. That
says nothing about the market's total fee: the v4 hook charges its fee on top
of the pool's LP fee.

Status: unaudited reference implementation with recorded Robinhood Chain testnet buy/sell/credit/claim evidence on a dedicated test PoolManager. See [testnet evidence](docs/TESTNET-MILESTONE-2026-11-15.md); this is not production readiness or a canonical venue integration.

Current priorities and implementation status: [delivery plan](docs/ROADMAP.md) and [go-to-market plan](docs/GO-TO-MARKET.md). The SDK, guarded simulations, carrier demo, offer directory, local payout checker, ML-DSA-65 report signatures, and testnet Playground are unified on this branch. Remaining pilot gates: real-wallet acceptance in [PLAYGROUND-ACCEPTANCE.md](docs/PLAYGROUND-ACCEPTANCE.md) and a first independent builder/carrier report ([CARRIER-PILOT.md](docs/CARRIER-PILOT.md) / [PAYOUT-PILOT.md](docs/PAYOUT-PILOT.md)). Candidate venues and carrier targets are tracked in [INTEGRATIONS-AND-MARKETS.md](docs/INTEGRATIONS-AND-MARKETS.md).

## Layout

| File | What it is |
| --- | --- |
| `src/INectar.sol` | The standard: four reads, one claim, three events. Every read takes a market id |
| `src/NectarBase.sol` | Drop-in bookkeeping: per-market terms, notice period, accrual, claim |
| `src/NectarClaimer.sol` | Collects from many Nectar contracts in one call |
| `src/NectarRouter8021.sol` | Turns an ERC-8021 builder code into a Nectar carrier |
| `src/lib/Suffix8021.sol` | Reads an ERC-8021 schema 0 suffix from calldata |
| `src/v4/NectarHook.sol` | Uniswap v4 hook: one hook, many pools, carrier in hookData. ETH-quoted pools only |
| `src/examples/NectarCurve.sol` | Minimal bonding curve that uses it (test fixture) |
| `src/examples/SimpleCodeRegistry.sol` | First-come code registry for testnets |
| `script/Deploy.s.sol` | Deploys the set; mines the hook's address |
| `test/` | Contract unit, fuzz, invariant, v4 hook and guarded-adapter tests |
| `sdk/` | Carrier reads, credit scans, guarded simulations, offer directory, payout settlement and ML-DSA-65 signing |
| `public/` | Board, testnet Playground (`playground.html`), Lounge (`lounge.html`), read-only live/guarded panels |
| `server/` | Pilot integration intake Worker (`handleIntake`) with daily caps and idempotent request IDs |
| `docs/ROADMAP.md` | Current status, acceptance gates and extension boundaries |
| `docs/INTEGRATIONS-AND-MARKETS.md` | Verified candidate markets, builder-code venues, v4 hooks and carrier outreach targets |

## Market ids

A single-market contract uses `bytes32(0)`. A v4 hook uses the pool's `PoolId`.
Balances are kept per token per contract, so one `claimNectar(token, carrier)`
covers every market inside a hook.

## Adding Nectar to a market

```solidity
contract MyMarket is NectarBase {
    function nectarToken(bytes32) external pure returns (address) { return address(0); }

    function setNectar(Terms calldata t) external onlyOwner { _postNectar(bytes32(0), t); }

    function _swap(..., address carrier) internal {
        uint256 fee = ...;
        uint256 bounty = _creditNectar(bytes32(0), address(0), carrier, trader, isBuy, notional, fee);
        _keep(fee - bounty);
    }

    function _sendNectar(address token, address to, uint256 amount) internal override { ... }
}
```

## Reading a market (carrier side)

```solidity
INectar.Terms memory t = INectar(market).nectarTerms(id);   // buyPips, sellPips, notice
(INectar.Terms memory next, uint64 at) = INectar(market).nectarPending(id);
uint256 owed = INectar(market).nectarOwed(token, me);
INectar(market).claimNectar(token, me);
```

Pips are millionths of the trade's notional in the quote asset: 2,500 = 0.25%.

On a v4 pool that uses `NectarHook`, name the carrier with
`hookData = abi.encode(carrier)`.

## Deploy

```
# Robinhood Chain testnet, chain id 46630
POOL_MANAGER=0x8366a39cc670b4001a1121b8f6a443a643e40951 \
forge script script/Deploy.s.sol \
  --rpc-url https://rpc.testnet.chain.robinhood.com \
  --private-key $KEY --broadcast
```

Leave `POOL_MANAGER` unset to skip the hook. Confirm the PoolManager address
for your chain before use; the one above is Uniswap's listed mainnet address,
and code exists at it on testnet, but that was not verified further.

## Rules the tests pin down

- Same price with or without a carrier (fuzzed, buy and sell).
- A raise applies at once; anything that lowers a field waits out the notice.
- Shortening the notice counts as lowering a field.
- Bounty never exceeds the fee taken on the trade.
- Anyone can trigger a claim; funds only go to the carrier.
- Naming yourself as carrier is a rebate, never a profit (fuzzed round trip).
- Every wei is accounted for under random trading, claims and term changes.
- A launch boost steps down on its own with no extra fields.
- A carrier's balance stays non-zero after a claim, which makes later credits cheaper.
- On v4: a swap that names ETH fills completely or reverts; control of a pool is handed over in two steps.
- On v4: per-pool terms, exact-input and exact-output swaps both ways, one claim across pools.

## Run

```
git submodule update --init --recursive
forge test
```
