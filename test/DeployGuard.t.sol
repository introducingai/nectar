// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";

contract DeployGuardTest is Test {
    function test_refusesOpenHookOffTestnets() public {
        vm.chainId(1);
        vm.setEnv("POOL_MANAGER", vm.toString(address(this)));
        vm.setEnv("HOOK_LAUNCHER", vm.toString(address(0)));
        vm.setEnv("ALLOW_OPEN_POOLS", "false");
        vm.setEnv("LOCAL_MANAGER", "false");
        Deploy d = new Deploy();
        vm.expectRevert(bytes("set HOOK_LAUNCHER: an open hook lets anyone take a token's pool first"));
        d.run();
    }

    function test_refusesLocalManagerOffTestnets() public {
        vm.chainId(1);
        vm.setEnv("POOL_MANAGER", vm.toString(address(0)));
        vm.setEnv("LOCAL_MANAGER", "true");
        Deploy d = new Deploy();
        vm.expectRevert(bytes("LOCAL_MANAGER is for test chains only"));
        d.run();
    }

    function test_refusesFirstComeRegistryOffTestnets() public {
        vm.chainId(1);
        vm.setEnv("CODE_REGISTRY", vm.toString(address(0)));
        vm.setEnv("CODE_ATTESTER", vm.toString(address(0)));
        vm.setEnv("POOL_MANAGER", vm.toString(address(0)));
        vm.setEnv("LOCAL_MANAGER", "false");
        Deploy d = new Deploy();
        vm.expectRevert(bytes("set CODE_REGISTRY or CODE_ATTESTER: the fallback registry is first-come"));
        d.run();
    }

    function test_refusesQuoteWithoutCode() public {
        vm.chainId(1);
        vm.setEnv("POOL_MANAGER", vm.toString(address(this)));
        vm.setEnv("HOOK_LAUNCHER", vm.toString(address(this)));
        vm.setEnv("HOOK_QUOTE", vm.toString(makeAddr("no code")));
        Deploy d = new Deploy();
        vm.expectRevert(bytes("HOOK_QUOTE has no code on this chain"));
        d.run();
        vm.setEnv("HOOK_QUOTE", vm.toString(address(0)));
    }
}
