// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {NectarHookTest} from "./NectarHook.t.sol";
import {NectarGuardedSell} from "../src/v4/NectarGuardedSell.sol";
import {IERC20Minimal} from "@uniswap/v4-core/src/interfaces/external/IERC20Minimal.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
contract NectarGuardedSellTest is NectarHookTest {
    NectarGuardedSell adapter;
    IERC20Minimal token;
    modifier ready() {
        adapter = new NectarGuardedSell(manager,poolA);
        token = IERC20Minimal(Currency.unwrap(poolA.currency1));
        _;
    }
    function test_sellDeliversCreditsClaimsAndConsumesExactApproval() public ready {
        uint256 amount=0.001 ether;
        token.approve(address(adapter),amount);
        uint256 ethBefore=address(this).balance;
        uint256 tokenBefore=token.balanceOf(address(this));
        uint256 got=adapter.sell(amount,1,block.timestamp,carrier);
        assertEq(address(this).balance-ethBefore,got);
        assertEq(tokenBefore-token.balanceOf(address(this)),amount);
        assertEq(token.allowance(address(this),address(adapter)),0);
        assertEq(address(adapter).balance,0);
        assertEq(token.balanceOf(address(adapter)),0);
        uint256 gross=got+address(hook).balance;
        uint256 owed=gross*500/1e6-1;
        assertEq(hook.nectarOwed(address(0),carrier),owed);
        assertEq(hook.claimNectar(address(0),carrier),owed);
        assertEq(carrier.balance,owed);
        _solvent();
    }
    function test_sellMinimumRevertsAtomically() public ready {
        token.approve(address(adapter),0.001 ether);
        uint256 beforeTokens=token.balanceOf(address(this));
        vm.expectRevert(NectarGuardedSell.TooLittleReceived.selector);
        adapter.sell(0.001 ether,type(uint256).max,block.timestamp,carrier);
        assertEq(token.balanceOf(address(this)),beforeTokens);
        assertEq(token.allowance(address(this),address(adapter)),0.001 ether);
        assertEq(address(hook).balance,0);
        assertEq(hook.nectarOutstanding(address(0)),0);
    }
    function test_sellRequiresApprovalAndRollsBackFees() public ready {
        vm.expectRevert(NectarGuardedSell.TransferFailed.selector);
        adapter.sell(0.001 ether,1,block.timestamp,carrier);
        assertEq(address(hook).balance,0);
        assertEq(hook.nectarOutstanding(address(0)),0);
    }
    function test_sellRejectsPartialFillBeforePullingTokens() public ready {
        vm.expectRevert(NectarGuardedSell.IncompleteFill.selector);
        adapter.sell(1e28,1,block.timestamp,carrier);
        assertEq(address(hook).balance,0);
    }
    function test_sellExpiredAndInvalidOrders() public ready {
        vm.warp(100);
        vm.expectRevert(NectarGuardedSell.Expired.selector);
        adapter.sell(1,1,99,carrier);
        vm.expectRevert(NectarGuardedSell.InvalidOrder.selector);
        adapter.sell(0,1,100,carrier);
        vm.expectRevert(NectarGuardedSell.InvalidOrder.selector);
        adapter.sell(1,0,100,carrier);
        vm.expectRevert(NectarGuardedSell.InvalidOrder.selector);
        adapter.sell(1,1,100,address(0));
    }
    function test_sellBlocksReentryDuringEthPayment() public ready {
        ReenteringSeller seller=new ReenteringSeller(adapter,token,carrier);
        token.transfer(address(seller),0.001 ether);
        uint256 got=seller.execute(0.001 ether);
        assertEq(address(seller).balance,got);
        assertEq(seller.errorSelector(),NectarGuardedSell.Busy.selector);
        _solvent();
    }
    function test_sellCallbackAuthorization() public ready {
        vm.expectRevert(NectarGuardedSell.UnauthorizedCallback.selector);
        adapter.unlockCallback("");
        vm.prank(address(manager));
        vm.expectRevert(NectarGuardedSell.UnauthorizedCallback.selector);
        adapter.unlockCallback("");
    }
}

contract ReenteringSeller {
    NectarGuardedSell adapter;
    IERC20Minimal token;
    address carrier;
    bytes4 public errorSelector;
    constructor(NectarGuardedSell a,IERC20Minimal t,address c){adapter=a;token=t;carrier=c;}
    function execute(uint256 amount) external returns(uint256){
        token.approve(address(adapter),amount);
        return adapter.sell(amount,1,block.timestamp,carrier);
    }
    receive() external payable {
        try adapter.sell(1,1,block.timestamp,carrier) { revert("reentry succeeded"); }
        catch(bytes memory reason){errorSelector=bytes4(reason);}
    }
}
