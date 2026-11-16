// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {NectarHook} from "./NectarHook.sol";

/// Fixed-pool exact-input token sells for native ETH. Unaudited testnet adapter.
/// Approve only the intended amount. Partial fills and short token settlement revert.
contract NectarGuardedSell {
    IPoolManager public immutable manager;
    PoolKey private pool;
    bool private active;
    error InvalidPool(); error InvalidOrder(); error Expired(); error Busy();
    error UnauthorizedCallback(); error IncompleteFill(); error TooLittleReceived();
    error TransferFailed(); error SettlementMismatch();
    constructor(IPoolManager m, PoolKey memory key) {
        if (address(m).code.length == 0 || Currency.unwrap(key.currency0) != address(0)
            || Currency.unwrap(key.currency1).code.length == 0 || address(key.hooks).code.length == 0
            || address(NectarHook(payable(address(key.hooks))).manager()) != address(m)) revert InvalidPool();
        manager = m; pool = key;
    }
    function poolKey() external view returns (PoolKey memory) { return pool; }
    function sell(uint256 amount, uint256 minOut, uint256 deadline, address carrier)
        external returns (uint256 received)
    {
        if (active) revert Busy();
        if (block.timestamp > deadline) revert Expired();
        if (amount == 0 || amount > uint256(uint128(type(int128).max)) || minOut == 0 || carrier == address(0)) revert InvalidOrder();
        active = true;
        received = abi.decode(manager.unlock(abi.encode(msg.sender, amount, minOut, carrier)), (uint256));
        active = false;
    }
    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(manager) || !active) revert UnauthorizedCallback();
        (address seller, uint256 amount, uint256 minOut, address carrier) = abi.decode(data, (address,uint256,uint256,address));
        PoolKey memory key = pool;
        BalanceDelta delta = manager.swap(key, SwapParams(false, -int256(amount), TickMath.MAX_SQRT_PRICE-1), abi.encode(carrier));
        if (int256(delta.amount1()) != -int256(amount) || delta.amount0() <= 0) revert IncompleteFill();
        uint256 output = uint256(uint128(delta.amount0()));
        if (output < minOut) revert TooLittleReceived();
        manager.sync(key.currency1);
        (bool ok, bytes memory result) = Currency.unwrap(key.currency1).call(
            abi.encodeWithSignature("transferFrom(address,address,uint256)", seller, address(manager), amount)
        );
        if (!ok || (result.length != 0 && (result.length != 32 || !abi.decode(result, (bool))))) revert TransferFailed();
        if (manager.settle() != amount) revert SettlementMismatch();
        // Native ETH is sent directly to the seller. A rejected payment reverts the entire swap.
        manager.take(key.currency0, seller, output);
        return abi.encode(output);
    }
}
