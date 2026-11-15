// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {IERC20Minimal} from "@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol";
import {NectarHook} from "./NectarHook.sol";

/// Fixed-pool exact-input native ETH buys only. Unaudited, testnet integration adapter.
contract NectarGuardedBuy {
    IPoolManager public immutable manager;
    PoolKey private pool;
    bool private active;
    error InvalidPool(); error InvalidOrder(); error Expired(); error Busy();
    error UnauthorizedCallback(); error IncompleteFill(); error TooLittleReceived();
    constructor(IPoolManager m, PoolKey memory key) {
        if(address(m).code.length==0 || Currency.unwrap(key.currency0)!=address(0)
            || Currency.unwrap(key.currency1).code.length==0 || address(key.hooks).code.length==0
            || address(NectarHook(payable(address(key.hooks))).manager())!=address(m)) revert InvalidPool();
        manager=m; pool=key;
    }
    function poolKey() external view returns(PoolKey memory) { return pool; }
    function buy(uint256 minOut,uint256 deadline,address carrier) external payable returns(uint256 received) {
        if(active) revert Busy();
        if(block.timestamp>deadline) revert Expired();
        if(msg.value==0 || msg.value>uint256(uint128(type(int128).max)) || minOut==0 || carrier==address(0)) revert InvalidOrder();
        active=true;
        received=abi.decode(manager.unlock(abi.encode(msg.sender,msg.value,minOut,carrier)),(uint256));
        active=false;
    }
    function unlockCallback(bytes calldata data) external returns(bytes memory) {
        if(msg.sender!=address(manager)||!active) revert UnauthorizedCallback();
        (address recipient,uint256 amount,uint256 minOut,address carrier)=abi.decode(data,(address,uint256,uint256,address));
        PoolKey memory key=pool;
        BalanceDelta delta=manager.swap(key,SwapParams(true,-int256(amount),TickMath.MIN_SQRT_PRICE+1),abi.encode(carrier));
        if(int256(delta.amount0())!=-int256(amount)||delta.amount1()<=0) revert IncompleteFill();
        uint256 output=uint256(uint128(delta.amount1()));
        if(output<minOut) revert TooLittleReceived();
        manager.settle{value:amount}();
        IERC20Minimal token=IERC20Minimal(Currency.unwrap(key.currency1));
        uint256 beforeBalance=token.balanceOf(recipient);
        manager.take(key.currency1,recipient,output);
        uint256 afterBalance=token.balanceOf(recipient);
        if(afterBalance<beforeBalance || afterBalance-beforeBalance<minOut) revert TooLittleReceived();
        return abi.encode(afterBalance-beforeBalance);
    }
}
