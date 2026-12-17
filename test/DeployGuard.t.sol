// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";

/// The deploy script reads environment variables, which every test in the
/// process shares. Forge runs tests in parallel, so the guards are checked in
/// one test, one after another, each with every variable it reads set.
contract DeployGuardTest is Test {
    function _env(string memory registry, string memory attester, string memory manager_, string memory local,
        string memory launcher, string memory quote) internal {
        vm.setEnv("CODE_REGISTRY", registry);
        vm.setEnv("CODE_ATTESTER", attester);
        vm.setEnv("POOL_MANAGER", manager_);
        vm.setEnv("LOCAL_MANAGER", local);
        vm.setEnv("HOOK_LAUNCHER", launcher);
        vm.setEnv("HOOK_QUOTE", quote);
        vm.setEnv("ALLOW_OPEN_POOLS", "false");
    }

    function test_guardsOffTestnets() public {
        vm.chainId(1);
        string memory zero = vm.toString(address(0));
        string memory me = vm.toString(address(this));
        Deploy d = new Deploy();

        // an open hook
        _env(me, zero, me, "false", zero, zero);
        vm.expectRevert(bytes("set HOOK_LAUNCHER: an open hook lets anyone take a token's pool first"));
        d.run();

        // a fresh local PoolManager
        _env(me, zero, zero, "true", me, zero);
        vm.expectRevert(bytes("LOCAL_MANAGER is for test chains only"));
        d.run();

        // the first-come code registry
        _env(zero, zero, zero, "false", zero, zero);
        vm.expectRevert(bytes("set CODE_REGISTRY or CODE_ATTESTER: the fallback registry is first-come"));
        d.run();

        // a quote asset with no code
        _env(me, zero, me, "false", me, vm.toString(makeAddr("no code")));
        vm.expectRevert(bytes("HOOK_QUOTE has no code on this chain"));
        d.run();

        _env(zero, zero, zero, "false", zero, zero);
    }
}
