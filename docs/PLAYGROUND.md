# Nectar Playground

An unaudited prototype on an isolated test PoolManager. Existing contracts and fixed demo amounts are unchanged. Site publication preserves the existing private audience.

## Participant flow

1. Connect an injected EVM wallet. The page requests testnet 46630 through switch-network, with add-network fallback. Faucet and manual setup links are beside the wallet controls. If the public RPC fails, configure a provider RPC inside the wallet.
2. Choose the carrier. Shared links suggest a beneficiary; attribution is not locked. The carrier and transaction sender are shown separately.
3. Buy with 0.00001 test ETH, or sell 0.000001 TEST (1,000,000,000,000 raw units). Sell approval is exact; current allowance and revoke are visible.
4. Preview binds account, carrier and chain, expires after 60 seconds, and checks minimum output/deadline. Submission repeats simulation and gas estimation, checks the wallet again, and includes chainId. Each transaction still requires wallet confirmation.
5. Check the receipt. Trade credits and claim payouts are decoded separately, with explorer links. Confirmation without a matching credit is not described as earning a reward.

## Recovery and accounting

Hashes and receipt details persist in this browser's local storage. Check a pending receipt manually; stop tracking releases the local lock but does not cancel the transaction. Inspect the wallet/explorer before retrying a replaced or dropped transaction. Clearing browser data loses this local history. If storage fails, save the displayed hash.

Extra ETH is reported as surplus and does not block actions. A deficit blocks the quote/rewards paths. This is a solvency check, not proof of contract safety. One retained wei is excluded from claimable rewards.

The old short-window activity feed is removed. Local receipts are not a global index, user count or proof of independent participation. Sender identity comes from the receipt, not the hook event's adapter field. Native sell output is not decoded as a transfer; consult the explorer. Carrier credit and claim events are decoded.

See [acceptance record](PLAYGROUND-ACCEPTANCE.md) for the latest automated results, existing operator evidence and outstanding wallet checks.

## Validation and remaining acceptance

Tests cover solvency/surplus, quote identity and expiry, network setup/rejection, known revert messages, hash persistence/recovery, receipt identity/events, checksum addresses and the UI module's recovery state. Syntax checks cover every public JS module. Browser QA checked no-wallet feedback/focus and a 320px frame without horizontal overflow.

A funded real wallet extension was not available during this QA. Before inviting people, the owner must exercise connect on the wrong network, buy, claim, sell approval/revoke, user rejection, and wallet replacement/cancellation followed by reload/recovery. No transactions were broadcast by this implementation pass. Contract tests remain in CI; no contract code changed.

## Community experiment

Invite five people only after owner acceptance and an explicit sharing decision. Record where they get stuck and whether they return. At least two trades should use a carrier different from the receipt sender; this does not prove two independent people. Test assets have no monetary value and claim gas can exceed demo rewards.

Token design is paused. There is no token sale, distribution, points system or revenue entitlement. The next product evidence is an external integration or repeated voluntary use, not manufactured test volume.
