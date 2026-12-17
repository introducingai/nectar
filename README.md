# Review and hosted board

See [independent review](docs/REVIEW-2026-11-13.md) for findings, primary-source corrections and roadmap. Contracts were changed in response to that review; see [the response](docs/REVIEW-RESPONSE-2026-11-13.md). Not audited.

Board: public/index.html. Run npm run check and npm test for static-board checks. No server/index.mjs exists; this is not the PumpDeck service.

# Nectar

Posted carrier bounties for onchain markets. A market that implements `INectar`
publishes what it pays whoever routes a trade to it, and credits that carrier in
the same transaction. The bounty comes out of the market's own fee, so on a
given market the trader's price is the same with or without a carrier. That
says nothing about the market's total fee: the v4 hook charges its fee on top
of the pool's LP fee.

Status: v0.3 reference code. Not audited by an independent firm; a
[self-review](docs/SECURITY-SELF-REVIEW-2026-12-17.md) is not a substitute. Deployed only to
Robinhood Chain testnet (see [testnet milestone](docs/TESTNET-MILESTONE-2026-11-15.md));
those deployments predate the pool-control change below and run the older hook code.
Nothing is on mainnet.

## Layout

| File | What it is |
| --- | --- |
| `src/INectar.sol` | The standard: four reads, one claim, three events. Every read takes a market id |
| `src/NectarBase.sol` | Drop-in bookkeeping: per-market terms, notice period, accrual, claim |
| `src/NectarClaimer.sol` | Collects from many Nectar contracts in one call |
| `src/NectarRouter8021.sol` | Turns an ERC-8021 builder code into a Nectar carrier |
| `src/lib/Suffix8021.sol` | Reads an ERC-8021 schema 0 suffix from calldata |
| `src/v4/NectarHook.sol` | Uniswap v4 hook: one hook, many pools, carrier in hookData. Each deployment quotes in native ETH or one standard ERC-20 such as WETH |
| `src/examples/NectarCurve.sol` | Minimal bonding curve that uses it (test fixture) |
| `src/examples/AttestedCodeRegistry.sol` | Builder-code registry where a code needs the attester's signature; for production |
| `src/examples/SimpleCodeRegistry.sol` | First-come code registry for testnets only (anyone can squat a code) |
| `script/Deploy.s.sol` | Deploys the set; mines the hook's address |
| `src/v4/NectarGuardedBuy.sol`, `NectarGuardedSell.sol` | Fixed-pool testnet adapters with minimum output and deadline |
| `test/` | 96 tests (166 runs: the guarded suites re-run the hook suite, the WETH suite runs with WETH on each side): unit, fuzz, invariants, v4 hook |
| `docs/AUDIT-PACKAGE.md` | Scope, threat model, invariants and known issues for an independent audit |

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

## Creating a v4 pool

Pools are created through the hook, which names the creator:

```solidity
hook.createPool(key, sqrtPriceX96, creator);
```

Calling `PoolManager.initialize` directly with the hook reverts. At deploy the
hook takes a `launcher`: when set, only that address can create pools, so
nobody can take a token's pool before its owner does. With no launcher
(testnets) anyone can create a pool, and the first caller picks its price and
creator. `script/Deploy.s.sol` refuses an open hook off testnets unless
`ALLOW_OPEN_POOLS=true`.

Each hook deployment has one quote asset, set at construction: native ETH, or
a standard ERC-20 such as the chain's WETH (`HOOK_QUOTE`). Every pool must hold
the quote on one side, and fees and bounties are paid in it. Pools with a
dynamic LP fee are refused. Fee-on-transfer and rebasing quote tokens are not
supported. To serve both ETH and WETH pools, deploy two hooks.

## Builder codes in production

`NectarRouter8021` pays whoever a code registry names for a builder code. Use
`AttestedCodeRegistry` (or another registry whose codes are verified) on any
real chain: a code registers only with the attester's signature, and only its
holder can change where it pays. `SimpleCodeRegistry` is first-come and is for
testnets only; `script/Deploy.s.sol` refuses it elsewhere. Set `CODE_REGISTRY`
to an existing registry, or `CODE_ATTESTER` (and optionally
`CODE_REGISTRY_ADMIN`) to deploy an attested one.

## Deploy

```
# Robinhood Chain testnet, chain id 46630
POOL_MANAGER=0x8366a39cc670b4001a1121b8f6a443a643e40951 \
HOOK_LAUNCHER=0xYourLauncher \
HOOK_QUOTE=0xWETHOnThisChain \
forge script script/Deploy.s.sol \
  --rpc-url https://rpc.testnet.chain.robinhood.com \
  --private-key $KEY --broadcast
```

Leave `POOL_MANAGER` unset to skip the hook, and `HOOK_QUOTE` unset for a
native-ETH hook. Confirm the PoolManager address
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
- On v4: pools only come through `createPool`; with a launcher set, nobody else can create one.
- On v4: per-pool terms, exact-input and exact-output swaps both ways, one claim across pools.

## Run

```
git submodule update --init --recursive
forge test
```
