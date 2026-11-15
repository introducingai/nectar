# Guarded testnet buy

NectarGuardedBuy is an unaudited, fixed-pool exact-input native ETH adapter. It talks directly to PoolManager, not the unrestricted test router. The buyer receives tokens directly. Carrier hookData is preserved; the hook records the adapter as the routing sender.

buy(minOut, deadline, carrier) takes the native input as msg.value. It requires positive minOut, nonzero carrier, unexpired deadline, full input consumption and at least minOut actual tokens delivered. A failure rolls back the swap and credits. No arbitrary target, recipient or pool can be supplied. There are no approvals or owner withdrawal functions. Forced ETH is not spent by later buyers.

Scope: buys only. No sells, exact-output, multihop or production deployment. The pool's test liquidity remains disposable. This is not an audit.

## Simulate deployment

With existing RPC, OWNER and nectar-owner keystore:

```bash
cd ~/nectar
git fetch origin
git switch --track origin/codex/guarded-buy
git submodule update --init --recursive
forge script script/DeployGuardedBuy.s.sol:DeployGuardedBuy \
 --rpc-url "$RPC" --account nectar-owner --sender "$OWNER"
```

The script accepts chain 46630 only and deploys just the adapter. No pool or hook is replaced, and it performs no trade. Review the simulation and gas estimate before rerunning with --broadcast --slow. Preserve the printed adapter address.

## Quote and simulate after deployment

The existing quote-agent example quotes the same pool through the test router. Obtain a fresh quote, then simulate buy on the new adapter with the selected minimum and a short deadline using eth_call from the funded trader, with the intended msg.value. Only the adapter enforces these bounds. A successful simulation is not a guarantee after pool state changes; never reuse an old quote blindly.

Test coverage: successful delivery and bounty, no adapter token/ETH residue, expired order, zero minimum, unauthorized and inactive callbacks, excessive minimum with atomic rollback. The inherited hook suite is also rerun with the fixture; inherited test counts are not new unique cases. Reentrancy has an active-call lock but a dedicated malicious-token test remains future hardening.
