// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {Test} from "forge-std/Test.sol";
import {V4Rehearsal} from "../script/V4Rehearsal.s.sol";

contract V4RehearsalTest is Test {
    V4Rehearsal rehearsal;
    address owner = address(0xA11CE);
    address carrier = address(0xCA771E);

    function setUp() public {
        vm.chainId(31337);
        vm.deal(owner, 0.01 ether);
        vm.setEnv("OWNER", vm.toString(owner));
        vm.setEnv("CARRIER", vm.toString(carrier));
        rehearsal = new V4Rehearsal();
    }

    function test_realDeploymentBuySellClaimAndAccounting() public {
        rehearsal.run();
        assertGt(address(rehearsal.manager()).code.length, 0);
        assertGt(address(rehearsal.hook()).code.length, 0);
        assertGt(carrier.balance, 0);
        assertEq(rehearsal.hook().nectarOwed(address(0), carrier), 0);
        assertEq(rehearsal.hook().nectarOutstanding(address(0)), 1);
        assertLt(0.01 ether - owner.balance, 0.00102 ether);
    }

    function test_rejectsMainnetBeforeBroadcast() public {
        vm.chainId(1);
        vm.expectRevert(bytes("test chains only"));
        rehearsal.run();
    }

    function test_rejectsMissingCarrier() public {
        vm.setEnv("CARRIER", vm.toString(address(0)));
        vm.expectRevert(bytes("distinct owner and carrier required"));
        rehearsal.run();
    }

    function test_rejectsInsufficientTestFunds() public {
        vm.deal(owner, 0);
        vm.expectRevert(bytes("need 0.001 test ETH plus gas"));
        rehearsal.run();
    }
}
