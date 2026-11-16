# Nectar Playground

The browser entry point is `public/playground.html`, linked from the board. It preserves the Site's existing private audience. Publishing this code does not make the repository or Site public.

## Participant flow

1. Use an injected EVM browser wallet (EIP-6963 discovery with legacy fallback). Select Robinhood Chain Testnet, chain 46630, with a funded test account.
2. Choose a carrier or use your connected address. Shared links disclose their carrier before trading; visitors can replace it.
3. Buy 0.00001 test ETH worth of TEST, or sell 1,000,000,000,000 raw TEST units. Preview uses the existing guarded simulation. Sell approval sets exactly that amount; revoke is available separately.
4. Review minimum output, beneficiary and deadline. Every submission is simulated again at latest, gas-estimated, and requires a wallet confirmation. Account and chain are rechecked before sending.
5. Check the receipt, refresh rewards, then claim to the displayed carrier. The connected wallet pays gas, which can exceed the reward. Receipt status 1 is required for success.

## Boundaries

Unaudited prototype, dedicated test PoolManager, no production venue integration. Fixed amounts only, no WalletConnect/mobile deep-link support, no faucet automation. Browser wallet RPC must support historical eth_call, eth_getLogs and gas estimation. Keys and RPC URLs are never requested or stored. No automatic wallet transaction or background polling. Transaction receipt checks are manual; retain the displayed hash before reloading. A wallet may offer replacement/cancellation outside this page.

Activity covers only the latest 2,000 blocks, capped to 30 displayed credits. Credits do not prove claims or independent users; there are no fabricated historical totals, rankings, airdrop points or token promises. One retained wei is excluded from claimable rewards by the hook.

## Validation

Automated tests cover calldata, exact approvals/revocation, wrong network/account, simulation failure, account changes during gas estimation, and credit log decoding. Browser QA covers no-wallet recovery, trade tabs, sharing field, dark theme and help disclosure. A funded wallet extension is not available in the QA browser: live signing and end-to-end wallet confirmation remain an operator acceptance test. Existing contract deployments are unchanged.

## Community and token direction

The first invitation is to try a visible trade → credit → claim loop and share a carrier link. Record completion, confusion and repeat participation without treating test activity as commercial adoption. Before any public campaign, deliberately choose Site access and provide a usable testnet funding route.

A Nectar token remains a design proposal, not a dependency or deployed feature. Keep carrier payouts in the market's fee asset. Possible roles to evaluate separately: governance over a protocol-owned incentive budget, or a bond for curated directory services with objective dispute rules. Neither is necessary for the present open bounty standard. Define budget sources, control, supply/allocation and actual demand before choosing a role; do not add a token gate just to manufacture utility. No token sale, distribution or revenue entitlement is implemented here.
