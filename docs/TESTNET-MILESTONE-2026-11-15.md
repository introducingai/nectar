# Nectar testnet milestone — 15 November 2026

## Evidence and scope

This record transcribes operator-supplied Foundry receipts, RPC reads and SDK output from Robinhood Chain testnet (chain 46630). It is not an independent chain verification or an audit. The v4 rehearsal uses a dedicated test PoolManager and TEST token, not a verified canonical deployment.

## Guarded buy

Adapter: `0x1ea8014643F368A3Da6a142993acdFD52199c2b3`.
Deployment transaction: `0x9adb3bd173a0e2aaf98f85afe5870aaf2dc3670ba6721f7beaad0e21da642acf`, block 153821067.

Successful buy: `0x6a1dceacd35ff53f8e88b83e013073f007bacb2c6ea49b486850baefd72bd445`, block 153821985.

- Native input: 10,000,000,000,000 wei (0.00001 test ETH).
- Minimum output: 9,555,820,461,443 raw TEST units; actual transfer: 9,603,839,659,742.
- Carrier credit: 25,000,000,000 wei.
- Impossible minimum simulation reverted with `TooLittleReceived()` (`0xc9f52c71`).
- Expired deadline simulation reverted with `Expired()` (`0x203d82d8`).
- Subsequent operator readback: carrier received 25,000,000,000 wei, claimable zero, retained carrier accounting 1 wei, hook balance minus creator and carrier liabilities zero. The final claim transaction hash and block were not supplied.

## Earlier integration evidence

Curve buy/sell, creator claims and builder-code curve router buy/sell completed with matching carrier payouts. The builder-code router is curve-only; v4 uses hookData attribution.

V4 hook: `0x3dB4388C5eFc84fd2Ab3d9C570F168966a7bd0CC`.
Test manager: `0xdeC0730E21FD0A15b723e1d404271F0C520fE4a9`.
Market: `0x7718254436231043d961435f8bb1e622c5157c93c08fb1d2934a8efa403dd1e0`.

Historical SDK credit scan recovered 25,000,000,000 wei for the buy at block 153797969 and 507,877,902 wei for the sell at block 153797975. Total credit 25,507,877,902 wei; payout 25,507,877,901 wei with 1 wei retained. At block 153798291 the hook held 84,649,680,143 wei against creator liabilities of 84,649,680,142 wei and carrier accounting of 1 wei.

## Board behavior

The protected quote panel is read-only. It validates chain, manager, pool and accounting, then simulates the deployed adapter twice at one block: first to obtain output, then with the calculated minimum and a five-minute chain-timestamp deadline. It sends no transaction. An RPC that permits browser requests and a funded trader are required. State changes can invalidate the snapshot. Hook and pool fees are included in simulated output; gas is excluded.

## Remaining scope

This proves a small testnet buy/credit/claim path, not general production readiness. Guarded sells, other pools, factory integration, adversarial review and carrier demand remain separate work. The hook fee is additional to the LP fee; their nominal sum is not an execution quote.


## Guarded sell completion — operator receipts

Sell adapter `0x0c2611aE576ce1e171AbE118DFD7705a7dE1762c` deployed at block 153896785, transaction `0x372352d6264e6c78191b574504f418136aca10a5e90b0598653d50530b537cf1`. Manager and PoolKey readbacks matched the rehearsal configuration.

Sell transaction `0x9a6894c640dcb8c9cedd775ee83765066ac5cc1ff76a43dbaccd2e800deb5171`, block 153903382, succeeded for 1,000,000,000,000 raw TEST units. Preflight output was 1,023,300,703,720 wei with a minimum of 1,018,184,200,201 wei. Impossible minimum and expired deadline simulations returned the expected TooLittleReceived and Expired selectors. Carrier credit increased by 516,818,537 wei. Remaining allowance and adapter token/ETH balances were all zero.

Claim transaction `0x761b960c0bfcc02b30aa081ae1ea014b28e5036df308942404becc913681e59b`, block 153903635, succeeded. Subsequent operator readback: carrier received 516,818,537 wei, claimable zero, retained carrier accounting 1 wei, accounting difference zero. The final readback block was not printed. Evidence is operator-supplied, not independently retrieved here.

The board and SDK now support fixed-size protected sell simulation. An insufficient allowance returns approval-required without pretending a swap simulation succeeded. The panel never approves tokens or broadcasts. The earlier remaining-scope entry for guarded sells is superseded by this testnet evidence; other pools, factory integration and independent security review remain outstanding.

SDK example (environment variables stay local): `SIDE=sell node examples/guarded-agent.mjs`. Requires RPC, TRADER and CARRIER. Uses the same implementation as the board; all reads are pinned to one block. A successful simulation returns status simulated, not an execution guarantee.
