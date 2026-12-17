# Redeploying the hook on Robinhood Chain testnet

The testnet hook at `0x3dB4388C5eFc84fd2Ab3d9C570F168966a7bd0CC` runs the code
from before 17 December (no `createPool`, no launcher, ETH only). This is how
to put the current hook on testnet. It runs from your own machine with your
own key; nothing here touches mainnet.

## What you need

- A deployer key with a little test ETH on chain 46630 (a few thousandths of an
  ETH covers the hook, router, curve and registry).
- The PoolManager on testnet. The README uses
  `0x8366a39cc670b4001a1121b8f6a443a643e40951`; confirm it is a real v4
  PoolManager there (`cast call $POOL_MANAGER "owner()(address)"` should answer,
  and Uniswap or the chain's docs should list it). The earlier milestone used
  its own test manager `0xdeC0730E21FD0A15b723e1d404271F0C520fE4a9`.
- For a WETH hook: the chain's WETH address, from the chain's docs.
- The CREATE2 deployer `0x4e59b44847b379578588920cA78FbF26c0B4956C` must exist
  on the chain (`cast code` should return bytecode).

## Steps

```
export RPC=https://rpc.testnet.chain.robinhood.com
export POOL_MANAGER=0x...           # confirmed above
export HOOK_LAUNCHER=0x...          # your address, or leave unset for an open testnet hook
# export HOOK_QUOTE=0x...           # WETH for a WETH hook; leave unset for native ETH

# 1. dry run against the chain, no broadcast
forge script script/Deploy.s.sol --rpc-url $RPC --sender $DEPLOYER

# 2. deploy
forge script script/Deploy.s.sol --rpc-url $RPC --private-key $KEY --broadcast
```

Run the script twice, once without and once with `HOOK_QUOTE`, if you want
both a native-ETH hook and a WETH hook.

## Check after deploying

```
cast call $HOOK "manager()(address)"  --rpc-url $RPC   # the PoolManager
cast call $HOOK "launcher()(address)" --rpc-url $RPC   # your launcher or zero
cast call $HOOK "quote()(address)"    --rpc-url $RPC   # zero or WETH
cast call $HOOK "feePips()(uint24)"   --rpc-url $RPC   # 10000 unless changed
```

Then create a pool with `createPool(key, sqrtPriceX96, creator)`, add
liquidity, and run one buy and one sell with `hookData = abi.encode(carrier)`
as in [V4-REHEARSAL.md](V4-REHEARSAL.md). Record the addresses and transaction
hashes in a new milestone note.

The guarded adapters are tied to one pool and one hook, so they need
redeploying against the new hook's pool too.
