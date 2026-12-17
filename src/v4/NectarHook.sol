// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary, toBeforeSwapDelta} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {SafeCast} from "@uniswap/v4-core/src/libraries/SafeCast.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {NectarBase} from "../NectarBase.sol";

/// @title NectarHook: Nectar for Uniswap v4 pools
/// @notice One hook serves every pool created with it. Each pool is a Nectar
///         market named by its PoolId. The hook charges its own fee on the
///         quote side of every swap; the carrier's bounty comes out of that
///         hook fee and the pool's creator keeps the rest.
///
///         The hook fee is IN ADDITION to the pool's LP fee. A trader on a
///         hooked pool pays both. What Nectar guarantees is narrower: on a
///         given pool the trader's price is identical with and without a
///         carrier. `feesOf` reports both fees so a directory can show the
///         total.
///
/// @dev    Quote asset. Each deployment serves one quote asset, fixed at
///         construction: native ETH (`quote` = address(0)) or one standard
///         ERC-20 such as WETH. Every pool must hold the quote on one side;
///         quote in is a buy and quote out is a sell. Native ETH always sorts
///         as currency0; an ERC-20 quote may be either currency. The quote
///         must move exactly the amount asked: fee-on-transfer, rebasing or
///         blocklisting tokens break the accounting and are not supported.
///         Fees and bounties are paid in the quote asset.
///
///         Charging rule. The fee is `feePips` of:
///           - the quote amount the swap names, when the quote is the
///             specified side (exact-input buy, exact-output sell). Such a
///             swap must fill completely or it reverts with PartialFill, so
///             the fee is never taken on quote that did not trade;
///           - the quote the pool actually moved, when the quote is the
///             unspecified side (exact-output buy, exact-input sell). Partial
///             fills are fine here: the fee follows the executed amount.
///         The fee rounds down, so a swap of less than PIPS / feePips units
///         of the quote (under 100 wei at 1%) pays no fee. Splitting a trade
///         that finely costs far more gas than it saves; see the review.
///
///         Pools with a dynamic LP fee are refused: this hook never sets one,
///         so such a pool would trade with no LP fee at all.
///
///         Control. Pools are created only through `createPool`, which names
///         the creator explicitly; a direct PoolManager.initialize with this
///         hook reverts. The deployer fixes a `launcher` at construction:
///           - launcher set (production): only the launcher can create pools,
///             so nobody can take the pool for a token before its owner does;
///           - launcher zero (open mode, testnets): anyone can create a pool
///             and the first to do so picks its price and creator.
///         The creator can hand control on with `offerCreator` and
///         `acceptCreator`. Fees are kept per pool, so a handover carries the
///         unclaimed balance.
///
///         The carrier is named with `hookData = abi.encode(address carrier)`,
///         the encoding Zora's coin hook uses for its trade referrer. Any
///         other hookData, including a 32-byte word that is not a clean
///         address, means "no carrier"; it never reverts the swap.
///
///         The hook's address must carry the flags: afterInitialize,
///         beforeSwap, afterSwap, beforeSwapReturnDelta, afterSwapReturnDelta.
contract NectarHook is NectarBase, IHooks {
    using PoolIdLibrary for PoolKey;
    using SafeCast for uint256;

    /// Upper bound on the hook fee: 10% of the quote notional.
    uint24 public constant MAX_FEE_PIPS = 100_000;

    IPoolManager public immutable manager;
    /// Hook fee on every swap, in pips of the quote notional. Added to the LP fee.
    uint24 public immutable feePips;
    /// The asset fees and bounties are taken and paid in: native ETH
    /// (address(0)) or one standard ERC-20 such as WETH.
    Currency public immutable quote;
    /// The only address that may create pools; address(0) lets anyone.
    address public immutable launcher;

    /// Posts the pool's terms and collects its share of the hook fee.
    mapping(PoolId => address) public creatorOf;
    /// Address the creator has offered control to; must accept to take over.
    mapping(PoolId => address) public pendingCreatorOf;
    /// Hook fees, net of bounties, waiting for the pool's creator.
    mapping(PoolId => uint256) public creatorOwed;
    uint256 public creatorOutstanding;

    event CreatorSet(PoolId indexed id, address indexed creator);
    event CreatorOffered(PoolId indexed id, address indexed to);

    error NotManager();
    error NotCreator();
    /// The pool does not hold this hook's quote asset.
    error NoQuoteInPool();
    /// The quote asset is neither native ETH nor a contract.
    error BadQuote();
    /// Dynamic LP fees are not supported.
    error DynamicFeeNotSupported();
    /// ETH arrived from somewhere other than the PoolManager.
    error UnexpectedEth();
    error BountyAboveFee();
    error HookNotImplemented();
    error SendFailed();
    error FeeOutOfRange();
    error NoManager();
    error NotOffered();
    error NotLauncher();
    error NoCreator();
    error WrongHook();
    /// Pools must be created through `createPool`.
    error InitializeThroughHook();
    /// A swap with the quote as the specified side did not fill completely.
    error PartialFill();

    modifier onlyManager() {
        if (msg.sender != address(manager)) revert NotManager();
        _;
    }

    constructor(IPoolManager manager_, uint24 feePips_, address launcher_, Currency quote_) {
        if (address(manager_).code.length == 0) revert NoManager();
        if (feePips_ == 0 || feePips_ > MAX_FEE_PIPS) revert FeeOutOfRange();
        if (!quote_.isAddressZero() && Currency.unwrap(quote_).code.length == 0) revert BadQuote();
        manager = manager_;
        feePips = feePips_;
        launcher = launcher_;
        quote = quote_;
    }

    /// Only the PoolManager sends ETH here, when it pays out a native fee.
    /// Anything else would sit in the hook with no way out.
    receive() external payable {
        if (msg.sender != address(manager) || !quote.isAddressZero()) revert UnexpectedEth();
    }

    // ------------------------------------------------------------------ pools

    /// @notice Create a pool on this hook and name who controls it.
    /// @dev    The only way to initialise a pool with this hook. With a launcher
    ///         set, only the launcher may call. `creator` posts terms and
    ///         collects the pool's share of the hook fee.
    function createPool(PoolKey calldata key, uint160 sqrtPriceX96, address creator) external returns (int24 tick) {
        if (launcher != address(0) && msg.sender != launcher) revert NotLauncher();
        if (creator == address(0)) revert NoCreator();
        if (address(key.hooks) != address(this)) revert WrongHook();
        if (!(key.currency0 == quote) && !(key.currency1 == quote)) revert NoQuoteInPool();
        if (LPFeeLibrary.isDynamicFee(key.fee)) revert DynamicFeeNotSupported();
        // PoolManager skips a hook's callbacks when the hook itself is the
        // caller, so afterInitialize does not run here. Checks live above.
        tick = manager.initialize(key, sqrtPriceX96);
        PoolId id = key.toId();
        creatorOf[id] = creator;
        emit CreatorSet(id, creator);
    }

    // ----------------------------------------------------------------- nectar

    /// Every pool on this hook pays bounties in the hook's quote asset.
    function nectarToken(bytes32) external view returns (address) {
        return Currency.unwrap(quote);
    }

    /// @notice The pool's creator posts terms. Raises apply now; cuts wait out the notice.
    function postNectar(PoolKey calldata key, Terms calldata terms) external {
        PoolId id = key.toId();
        if (msg.sender != creatorOf[id]) revert NotCreator();
        if (terms.buyPips > feePips || terms.sellPips > feePips) revert BountyAboveFee();
        _postNectar(PoolId.unwrap(id), terms);
    }

    /// @notice The creator collects the pool's hook fees, net of bounties.
    function claimCreator(PoolKey calldata key) external returns (uint256 amount) {
        PoolId id = key.toId();
        if (msg.sender != creatorOf[id]) revert NotCreator();
        amount = creatorOwed[id];
        creatorOwed[id] = 0;
        creatorOutstanding -= amount;
        _send(msg.sender, amount);
    }

    /// @notice Step 1 of a handover: the creator names who should take over.
    ///         Offering address(0) withdraws an offer.
    function offerCreator(PoolKey calldata key, address to) external {
        PoolId id = key.toId();
        if (msg.sender != creatorOf[id]) revert NotCreator();
        pendingCreatorOf[id] = to;
        emit CreatorOffered(id, to);
    }

    /// @notice Step 2: the named address accepts. Posted terms and unclaimed
    ///         fees stay with the pool.
    function acceptCreator(PoolKey calldata key) external {
        PoolId id = key.toId();
        if (msg.sender != pendingCreatorOf[id] || msg.sender == address(0)) revert NotOffered();
        creatorOf[id] = msg.sender;
        pendingCreatorOf[id] = address(0);
        emit CreatorSet(id, msg.sender);
    }

    /// @notice Both fees a trader pays on this pool, so a directory can show the total.
    /// @return hookFeePips     This hook's fee on the quote notional.
    /// @return lpFeePips       The pool's static LP fee; 0 when the fee is dynamic.
    /// @return lpFeeIsDynamic  True when the LP fee is set per swap by a hook.
    function feesOf(PoolKey calldata key)
        external
        view
        returns (uint24 hookFeePips, uint24 lpFeePips, bool lpFeeIsDynamic)
    {
        lpFeeIsDynamic = LPFeeLibrary.isDynamicFee(key.fee);
        return (feePips, lpFeeIsDynamic ? 0 : key.fee, lpFeeIsDynamic);
    }

    function _sendNectar(address, address to, uint256 amount) internal override {
        _send(to, amount);
    }

    // ------------------------------------------------------------------ hooks

    /// Runs only when someone other than this hook initialises a pool with it
    /// (PoolManager skips callbacks on the hook's own calls), so it always
    /// refuses: pools must come through `createPool`.
    function afterInitialize(address, PoolKey calldata, uint160, int24) external view onlyManager returns (bytes4) {
        revert InitializeThroughHook();
    }

    /// The quote is the specified currency on an exact-input buy and an
    /// exact-output sell. Take the fee here by adjusting the specified amount.
    function beforeSwap(address sender, PoolKey calldata key, SwapParams calldata params, bytes calldata hookData)
        external
        onlyManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        (bool quoteIs0, bool quoteSpecified) = _sides(key, params);
        if (!quoteSpecified) return (IHooks.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, 0);

        uint256 notional =
            params.amountSpecified < 0 ? uint256(-params.amountSpecified) : uint256(params.amountSpecified);
        uint256 fee = _charge(key, sender, params.zeroForOne == quoteIs0, notional, hookData);
        return (IHooks.beforeSwap.selector, toBeforeSwapDelta(fee.toInt128(), 0), 0);
    }

    /// Otherwise the quote is the unspecified currency. Take the fee from the result.
    function afterSwap(
        address sender,
        PoolKey calldata key,
        SwapParams calldata params,
        BalanceDelta delta,
        bytes calldata hookData
    ) external onlyManager returns (bytes4, int128) {
        (bool quoteIs0, bool quoteSpecified) = _sides(key, params);
        int128 moved = quoteIs0 ? delta.amount0() : delta.amount1();
        if (quoteSpecified) {
            // The fee was taken in beforeSwap on the amount the swap named.
            // Hold the pool to that amount: what it moved must equal the
            // request adjusted by the fee, or the fee was charged on quote that
            // never traded.
            uint256 named =
                params.amountSpecified < 0 ? uint256(-params.amountSpecified) : uint256(params.amountSpecified);
            int256 expected = params.amountSpecified + int256(named * feePips / PIPS);
            if (int256(moved) != expected) revert PartialFill();
            return (IHooks.afterSwap.selector, 0);
        }

        uint256 notional = uint256(uint128(moved < 0 ? -moved : moved));
        uint256 fee = _charge(key, sender, params.zeroForOne == quoteIs0, notional, hookData);
        return (IHooks.afterSwap.selector, fee.toInt128());
    }

    function _charge(PoolKey calldata key, address trader, bool buy, uint256 notional, bytes calldata hookData)
        private
        returns (uint256 fee)
    {
        fee = notional * feePips / PIPS;
        if (fee == 0) return 0;
        manager.take(quote, address(this), fee);

        PoolId id = key.toId();
        uint256 bounty = _creditNectar(
            PoolId.unwrap(id), Currency.unwrap(quote), _carrierIn(hookData), trader, buy, notional, fee
        );
        creatorOwed[id] += fee - bounty;
        creatorOutstanding += fee - bounty;
    }

    /// @dev A carrier is exactly one ABI-encoded address. Anything else,
    ///      including a 32-byte word with bits set above the address, is
    ///      treated as no carrier so that bad attribution cannot block a swap.
    function _carrierIn(bytes calldata hookData) private pure returns (address) {
        if (hookData.length != 32) return address(0);
        uint256 word = uint256(bytes32(hookData));
        if (word >> 160 != 0) return address(0);
        return address(uint160(word));
    }

    /// @dev Which side holds the quote, and whether the swap names its amount.
    ///      createPool guarantees the quote is on one side of every pool here.
    function _sides(PoolKey calldata key, SwapParams calldata params)
        private
        view
        returns (bool quoteIs0, bool quoteSpecified)
    {
        quoteIs0 = key.currency0 == quote;
        bool specifiedIs0 = params.zeroForOne == (params.amountSpecified < 0);
        quoteSpecified = specifiedIs0 == quoteIs0;
    }

    function _send(address to, uint256 amount) private {
        if (quote.isAddressZero()) {
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert SendFailed();
        } else {
            CurrencyLibrary.transfer(quote, to, amount);
        }
    }

    // ------------------------------------------------- hooks this one never uses

    function beforeInitialize(address, PoolKey calldata, uint160) external pure returns (bytes4) {
        revert HookNotImplemented();
    }

    function beforeAddLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterAddLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeRemoveLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterRemoveLiquidity(
        address,
        PoolKey calldata,
        ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }
}
