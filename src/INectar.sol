// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Nectar: posted carrier bounties for onchain markets
/// @notice A contract that implements INectar publishes what each of its
///         markets pays the carrier of a trade (the frontend, bot, wallet or
///         agent that routed it) and credits that carrier in the same
///         transaction as the trade.
/// @dev    One contract may hold one market or many (a Uniswap v4 hook serves
///         every pool that uses it). Markets are named by a bytes32 id:
///         a single-market contract uses bytes32(0); a v4 hook uses the PoolId.
///
///         Rates are in pips: 1 pip = 1e-6 of the trade's notional, measured
///         in the market's quote asset. 2_500 pips = 0.25%.
///
///         The bounty MUST come out of the fee the market already charges.
///         A trade with no carrier MUST cost the trader exactly the same.
///
///         Units (v1): a market's bounty is paid in the same asset its
///         notional is measured in. `nectarToken(market)` MUST be that quote
///         asset, and the bounty is `notional * pips / 1e6` in its smallest
///         unit, rounded down. Markets whose fee or payout is in another asset
///         are out of scope for v1; no price conversion is defined.
interface INectar {
    struct Terms {
        /// Bounty on a trade that buys the market's asset.
        uint24 buyPips;
        /// Bounty on a trade that sells the market's asset.
        uint24 sellPips;
        /// Seconds of warning the market gives before any field can fall.
        uint32 notice;
    }

    /// @notice New terms were posted for `market`. `effectiveAt` is now for a
    ///         raise and now + the notice in force for anything that lowers a field.
    event NectarPosted(
        bytes32 indexed market, uint24 buyPips, uint24 sellPips, uint32 notice, uint64 effectiveAt
    );

    /// @notice `carrier` was credited `amount` of `token` for a trade of
    ///         `notional` by `trader` on `market`.
    event NectarPaid(
        bytes32 indexed market,
        address indexed carrier,
        address indexed trader,
        address token,
        bool buy,
        uint256 notional,
        uint256 amount
    );

    /// @notice `amount` of `token` owed to `carrier` was sent to it.
    event NectarClaimed(address indexed carrier, address indexed token, uint256 amount);

    /// @notice Asset `market` pays bounties in. address(0) is the native coin.
    function nectarToken(bytes32 market) external view returns (address);

    /// @notice Terms in force on `market` for a trade in the current block.
    function nectarTerms(bytes32 market) external view returns (Terms memory);

    /// @notice Terms scheduled to replace the current ones on `market`.
    /// @return next        The scheduled terms.
    /// @return effectiveAt Unix time they take over; 0 when nothing is scheduled.
    function nectarPending(bytes32 market) external view returns (Terms memory next, uint64 effectiveAt);

    /// @notice `token` that `carrier` can claim now, across every market in
    ///         this contract. An implementation MAY hold back a dust amount
    ///         (the reference keeps 1 unit per carrier) and MUST exclude it here.
    function nectarOwed(address token, address carrier) external view returns (uint256);

    /// @notice Send `carrier` everything `nectarOwed` reports in `token`. Callable by
    ///         anyone; funds only ever go to `carrier`. Returns 0 when
    ///         nothing is owed.
    function claimNectar(address token, address carrier) external returns (uint256 amount);
}
