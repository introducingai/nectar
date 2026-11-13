// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary, toBeforeSwapDelta} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {NectarBase} from "../NectarBase.sol";

/// @title NectarHook: Nectar for Uniswap v4 pools
/// @notice One hook serves every pool created with it. Each pool is a Nectar
///         market named by its PoolId. The hook charges one fee on the ETH
///         side of every swap; the carrier's bounty comes out of that fee and
///         the pool's creator keeps the rest.
/// @dev    v0.2 scope: pools whose currency0 is native ETH. ETH is the quote
///         asset, so ETH in is a buy and ETH out is a sell.
///         The carrier is named with `hookData = abi.encode(address carrier)`,
///         the encoding Zora's coin hook uses for its trade referrer.
///         The hook's address must carry the flags: afterInitialize,
///         beforeSwap, afterSwap, beforeSwapReturnDelta, afterSwapReturnDelta.
contract NectarHook is NectarBase, IHooks {
    using PoolIdLibrary for PoolKey;

    IPoolManager public immutable manager;
    /// Fee on every swap, in pips of the ETH notional.
    uint24 public immutable feePips;

    /// Whoever initialised the pool. Posts its terms and collects its fees.
    mapping(PoolId => address) public creatorOf;
    mapping(address creator => uint256) public creatorOwed;
    uint256 public creatorOutstanding;

    event CreatorSet(PoolId indexed id, address indexed creator);

    error NotManager();
    error NotCreator();
    error QuoteMustBeNative();
    error BountyAboveFee();
    error HookNotImplemented();
    error SendFailed();

    modifier onlyManager() {
        if (msg.sender != address(manager)) revert NotManager();
        _;
    }

    constructor(IPoolManager manager_, uint24 feePips_) {
        manager = manager_;
        feePips = feePips_;
    }

    receive() external payable {}

    // ----------------------------------------------------------------- nectar

    function nectarToken(bytes32) external pure returns (address) {
        return address(0);
    }

    /// @notice The pool's creator posts terms. Raises apply now; cuts wait out the notice.
    function postNectar(PoolKey calldata key, Terms calldata terms) external {
        PoolId id = key.toId();
        if (msg.sender != creatorOf[id]) revert NotCreator();
        if (terms.buyPips > feePips || terms.sellPips > feePips) revert BountyAboveFee();
        _postNectar(PoolId.unwrap(id), terms);
    }

    function claimCreator(address creator) external returns (uint256 amount) {
        amount = creatorOwed[creator];
        creatorOwed[creator] = 0;
        creatorOutstanding -= amount;
        _send(creator, amount);
    }

    function _sendNectar(address, address to, uint256 amount) internal override {
        _send(to, amount);
    }

    // ------------------------------------------------------------------ hooks

    function afterInitialize(address sender, PoolKey calldata key, uint160, int24)
        external
        onlyManager
        returns (bytes4)
    {
        if (!key.currency0.isAddressZero()) revert QuoteMustBeNative();
        PoolId id = key.toId();
        creatorOf[id] = sender;
        emit CreatorSet(id, sender);
        return IHooks.afterInitialize.selector;
    }

    /// ETH is the specified currency on an exact-input buy and an exact-output
    /// sell. Take the fee here by adjusting the specified amount.
    function beforeSwap(address sender, PoolKey calldata key, SwapParams calldata params, bytes calldata hookData)
        external
        onlyManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        bool ethSpecified = params.zeroForOne == (params.amountSpecified < 0);
        if (!ethSpecified) return (IHooks.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, 0);

        uint256 notional =
            params.amountSpecified < 0 ? uint256(-params.amountSpecified) : uint256(params.amountSpecified);
        uint256 fee = _charge(key, sender, params.zeroForOne, notional, hookData);
        return (IHooks.beforeSwap.selector, toBeforeSwapDelta(int128(int256(fee)), 0), 0);
    }

    /// Otherwise ETH is the unspecified currency. Take the fee from the result.
    function afterSwap(
        address sender,
        PoolKey calldata key,
        SwapParams calldata params,
        BalanceDelta delta,
        bytes calldata hookData
    ) external onlyManager returns (bytes4, int128) {
        bool ethSpecified = params.zeroForOne == (params.amountSpecified < 0);
        if (ethSpecified) return (IHooks.afterSwap.selector, 0);

        int128 eth = delta.amount0();
        uint256 notional = uint256(uint128(eth < 0 ? -eth : eth));
        uint256 fee = _charge(key, sender, params.zeroForOne, notional, hookData);
        return (IHooks.afterSwap.selector, int128(int256(fee)));
    }

    function _charge(PoolKey calldata key, address trader, bool buy, uint256 notional, bytes calldata hookData)
        private
        returns (uint256 fee)
    {
        fee = notional * feePips / PIPS;
        if (fee == 0) return 0;
        manager.take(key.currency0, address(this), fee);

        PoolId id = key.toId();
        address carrier = hookData.length == 32 ? abi.decode(hookData, (address)) : address(0);
        uint256 bounty = _creditNectar(PoolId.unwrap(id), address(0), carrier, trader, buy, notional, fee);
        creatorOwed[creatorOf[id]] += fee - bounty;
        creatorOutstanding += fee - bounty;
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert SendFailed();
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
