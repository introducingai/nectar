// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {NectarHookTest} from "./NectarHook.t.sol";
import {NectarGuardedBuy} from "../src/v4/NectarGuardedBuy.sol";
import {IERC20Minimal} from "@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
contract NectarGuardedBuyTest is NectarHookTest {
    function test_guardedBuyCreditsAndDelivers() public {
        NectarGuardedBuy adapter=new NectarGuardedBuy(manager,poolA);
        IERC20Minimal token=IERC20Minimal(Currency.unwrap(poolA.currency1));
        uint256 beforeBalance=token.balanceOf(address(this));
        uint256 got=adapter.buy{value:0.001 ether}(1,block.timestamp,carrier);
        assertEq(token.balanceOf(address(this))-beforeBalance,got);
        assertEq(hook.nectarOwed(address(0),carrier),2500000000000-1);
        assertEq(address(adapter).balance,0);
        assertEq(token.balanceOf(address(adapter)),0);
        _solvent();
    }
    function test_guardedMinimumRevertsAtomically() public {
        NectarGuardedBuy adapter=new NectarGuardedBuy(manager,poolA);
        uint256 beforeBalance=address(this).balance;
        vm.expectRevert(NectarGuardedBuy.TooLittleReceived.selector);
        adapter.buy{value:0.001 ether}(type(uint256).max,block.timestamp,carrier);
        assertEq(address(this).balance,beforeBalance);
        assertEq(hook.nectarOutstanding(address(0)),0);
        assertEq(address(hook).balance,0);
    }
    function test_guardedExpiredOrder() public {
        NectarGuardedBuy adapter=new NectarGuardedBuy(manager,poolA);
        vm.warp(100);
        vm.expectRevert(NectarGuardedBuy.Expired.selector);
        adapter.buy{value:0.001 ether}(1,99,carrier);
    }
    function test_guardedRejectsZeroMinimum() public {
        NectarGuardedBuy adapter=new NectarGuardedBuy(manager,poolA);
        vm.expectRevert(NectarGuardedBuy.InvalidOrder.selector);
        adapter.buy{value:0.001 ether}(0,block.timestamp,carrier);
    }
    function test_guardedCallbackCannotBeCalledDirectly() public {
        NectarGuardedBuy adapter=new NectarGuardedBuy(manager,poolA);
        vm.expectRevert(NectarGuardedBuy.UnauthorizedCallback.selector);
        adapter.unlockCallback("");
        vm.prank(address(manager));
        vm.expectRevert(NectarGuardedBuy.UnauthorizedCallback.selector);
        adapter.unlockCallback("");
    }
}
