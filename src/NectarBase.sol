// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {INectar} from "./INectar.sol";

/// @title NectarBase: drop-in implementation of INectar's bookkeeping
/// @notice Inherit, then:
///   1. implement `nectarToken` and `_sendNectar`,
///   2. call `_postNectar` from an access-controlled function,
///   3. call `_creditNectar` in the fee path of every trade.
abstract contract NectarBase is INectar {
    uint256 internal constant PIPS = 1_000_000;

    struct Book {
        Terms current;
        Terms next;
        uint64 nextAt; // 0 = nothing scheduled
    }

    mapping(bytes32 market => Book) private _books;

    /// Raw balances. After a carrier's first claim one unit stays behind so
    /// the slot never returns to zero. A later credit then changes a non-zero
    /// value instead of setting a zero one, which costs far less gas. This is
    /// about the stored value, not about warm or cold access, which is
    /// per-transaction and unaffected.
    ///
    /// Consequence: one unit per (token, carrier) is never paid out, and a
    /// first credit of exactly one unit cannot be claimed. `nectarOwed`
    /// reports the claimable amount, which excludes that unit.
    mapping(address token => mapping(address carrier => uint256)) private _owed;

    /// Sum of raw balances per token. A market must keep this much liquid.
    mapping(address token => uint256) public nectarOutstanding;

    // ---------------------------------------------------------------- reads

    function nectarTerms(bytes32 market) public view returns (Terms memory) {
        Book storage b = _books[market];
        return _matured(b) ? b.next : b.current;
    }

    function nectarPending(bytes32 market) external view returns (Terms memory next, uint64 effectiveAt) {
        Book storage b = _books[market];
        if (b.nextAt == 0 || _matured(b)) return (next, 0);
        return (b.next, b.nextAt);
    }

    function nectarOwed(address token, address carrier) external view returns (uint256) {
        uint256 raw = _owed[token][carrier];
        return raw > 1 ? raw - 1 : 0;
    }

    // ---------------------------------------------------------------- claim

    function claimNectar(address token, address carrier) external returns (uint256 amount) {
        uint256 raw = _owed[token][carrier];
        if (raw <= 1) return 0;
        amount = raw - 1;
        _owed[token][carrier] = 1;
        nectarOutstanding[token] -= amount;
        emit NectarClaimed(carrier, token, amount);
        _sendNectar(token, carrier, amount);
    }

    // ------------------------------------------------------------- internal

    /// @dev Post new terms for `market`. A change that lowers no field takes
    ///      effect now and drops anything scheduled. Any other change waits
    ///      out the notice period currently in force, and replaces anything
    ///      scheduled.
    function _postNectar(bytes32 market, Terms memory t) internal {
        Book storage b = _books[market];
        _roll(b);
        Terms memory c = b.current;
        bool raise = t.buyPips >= c.buyPips && t.sellPips >= c.sellPips && t.notice >= c.notice;
        if (raise || c.notice == 0) {
            b.current = t;
            b.nextAt = 0;
            emit NectarPosted(market, t.buyPips, t.sellPips, t.notice, uint64(block.timestamp));
        } else {
            b.next = t;
            b.nextAt = uint64(block.timestamp) + c.notice;
            emit NectarPosted(market, t.buyPips, t.sellPips, t.notice, b.nextAt);
        }
    }

    /// @dev Credit the carrier of a trade. Call once per trade from the fee
    ///      path, after the fee is known.
    /// @param market   The market traded on.
    /// @param token    The market's nectar token (what `fee` is denominated in).
    /// @param carrier  Who routed the trade; address(0) when nobody did.
    /// @param trader   Who the trade is for (event only).
    /// @param buy      True when the trade buys the market's asset.
    /// @param notional Trade size in the quote asset, before fees.
    /// @param fee      Fee the market took on this trade.
    /// @return amount  Bounty credited; never more than `fee`. The caller
    ///                 keeps `fee - amount`.
    function _creditNectar(
        bytes32 market,
        address token,
        address carrier,
        address trader,
        bool buy,
        uint256 notional,
        uint256 fee
    ) internal returns (uint256 amount) {
        if (carrier == address(0)) return 0;
        Book storage b = _books[market];
        _roll(b);
        uint256 pips = buy ? b.current.buyPips : b.current.sellPips;
        if (pips == 0) return 0;
        amount = notional * pips / PIPS;
        if (amount > fee) amount = fee;
        if (amount == 0) return 0;
        _owed[token][carrier] += amount;
        nectarOutstanding[token] += amount;
        emit NectarPaid(market, carrier, trader, token, buy, notional, amount);
    }

    /// @dev Move `amount` of `token` to `to`. State is already updated.
    function _sendNectar(address token, address to, uint256 amount) internal virtual;

    function _matured(Book storage b) private view returns (bool) {
        return b.nextAt != 0 && block.timestamp >= b.nextAt;
    }

    function _roll(Book storage b) private {
        if (_matured(b)) {
            b.current = b.next;
            b.nextAt = 0;
        }
    }
}
