// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {INectar} from "../src/INectar.sol";
import {NectarClaimer} from "../src/NectarClaimer.sol";
import {NectarRouter8021, ICodeRegistry} from "../src/NectarRouter8021.sol";
import {NectarCurve} from "../src/examples/NectarCurve.sol";
import {SimpleCodeRegistry} from "../src/examples/SimpleCodeRegistry.sol";
import {AttestedCodeRegistry} from "../src/examples/AttestedCodeRegistry.sol";
import {NectarHook} from "../src/v4/NectarHook.sol";

/// Deploys the Nectar reference set.
///
/// Environment:
///   CODE_REGISTRY   optional  an existing ERC-8021 registry whose codes are attested
///   CODE_ATTESTER   optional  with no CODE_REGISTRY, deploy an AttestedCodeRegistry with this
///                             attester; CODE_REGISTRY_ADMIN (default: deployer) can revoke
///                   Off testnets one of the two is required. Testnets fall back to a
///                   first-come SimpleCodeRegistry, which anyone can squat.
///   POOL_MANAGER    optional  Uniswap v4 PoolManager; the hook is skipped if unset
///   LOCAL_MANAGER   optional  "true" deploys a fresh PoolManager first (local chains only)
///   HOOK_FEE_PIPS   optional  hook fee, default 10000 (1%)
///   HOOK_LAUNCHER   required off testnets  the only address allowed to create pools
///   ALLOW_OPEN_POOLS optional "true" deploys an open hook (no launcher) off testnets
///   HOOK_QUOTE      optional  quote asset for the hook: unset for native ETH, or a
///                             standard ERC-20 such as the chain's WETH
///
///   forge script script/Deploy.s.sol --rpc-url $RPC --private-key $KEY --broadcast
contract Deploy is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    uint160 constant FLAGS = Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
        | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;

    function run() external {
        address registry = vm.envOr("CODE_REGISTRY", address(0));
        address manager = vm.envOr("POOL_MANAGER", address(0));
        uint256 hookFeeIn = vm.envOr("HOOK_FEE_PIPS", uint256(10_000));
        require(hookFeeIn > 0 && hookFeeIn <= 100_000, "HOOK_FEE_PIPS must be 1..100000");
        uint24 hookFee = uint24(hookFeeIn);
        require(manager == address(0) || manager.code.length > 0, "POOL_MANAGER has no code on this chain");
        address launcher = vm.envOr("HOOK_LAUNCHER", address(0));
        address quote = vm.envOr("HOOK_QUOTE", address(0));
        require(quote == address(0) || quote.code.length > 0, "HOOK_QUOTE has no code on this chain");
        bool testChain = block.chainid == 46630 || block.chainid == 31337;
        bool localManager = vm.envOr("LOCAL_MANAGER", false);
        require(!localManager || testChain, "LOCAL_MANAGER is for test chains only");
        require(
            (manager == address(0) && !localManager) || launcher != address(0) || testChain
                || vm.envOr("ALLOW_OPEN_POOLS", false),
            "set HOOK_LAUNCHER: an open hook lets anyone take a token's pool first"
        );
        address codeAttester = vm.envOr("CODE_ATTESTER", address(0));
        require(
            registry != address(0) || codeAttester != address(0) || testChain,
            "set CODE_REGISTRY or CODE_ATTESTER: the fallback registry is first-come"
        );

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();

        if (registry == address(0) && codeAttester != address(0)) {
            address codeAdmin = vm.envOr("CODE_REGISTRY_ADMIN", deployer);
            registry = address(new AttestedCodeRegistry(codeAdmin, codeAttester));
        } else if (registry == address(0)) {
            registry = address(new SimpleCodeRegistry());
        }
        NectarClaimer claimer = new NectarClaimer();
        NectarRouter8021 router = new NectarRouter8021(ICodeRegistry(registry));
        NectarCurve curve = new NectarCurve(
            "Nectar Test Flower", "FLWR", deployer, 10_000, 1 ether, INectar.Terms(2_500, 500, 7 days)
        );

        if (manager == address(0) && localManager) {
            manager = address(new PoolManager(deployer));
        }

        address hook;
        if (manager != address(0)) {
            bytes memory init = abi.encodePacked(type(NectarHook).creationCode, abi.encode(manager, hookFee, launcher, quote));
            (bytes32 salt, address predicted) = _mine(keccak256(init));
            (bool ok,) = CREATE2_DEPLOYER.call(abi.encodePacked(salt, init));
            require(ok && predicted.code.length > 0, "hook deploy failed");
            hook = predicted;
        }
        vm.stopBroadcast();

        console2.log("chain id        ", block.chainid);
        console2.log("code registry   ", registry);
        console2.log("NectarClaimer   ", address(claimer));
        console2.log("NectarRouter8021", address(router));
        console2.log("NectarCurve     ", address(curve));
        console2.log("PoolManager     ", manager);
        console2.log("NectarHook      ", hook);
        console2.log("Hook launcher   ", launcher);
        console2.log("Hook quote      ", quote);
    }

    /// Find a salt whose CREATE2 address ends in exactly the hook's flag bits.
    function _mine(bytes32 initHash) internal pure returns (bytes32 salt, address at) {
        for (uint256 i; i < 500_000; ++i) {
            salt = bytes32(i);
            at = address(
                uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), CREATE2_DEPLOYER, salt, initHash))))
            );
            if (uint160(at) & Hooks.ALL_HOOK_MASK == FLAGS) return (salt, at);
        }
        revert("no salt found");
    }
}
