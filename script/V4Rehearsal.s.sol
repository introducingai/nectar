// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {ERC20} from "@uniswap/v4-core/lib/solmate/src/tokens/ERC20.sol";
import {NectarHook} from "../src/v4/NectarHook.sol";
import {INectar} from "../src/INectar.sol";

contract RehearsalToken is ERC20 {
    constructor(address owner) ERC20("Nectar rehearsal ONLY", "TEST", 18) { _mint(owner, 1 ether); }
}

/// Dedicated CREATE2 factory: no dependency on a canonical deployer address.
contract RehearsalHookFactory {
    function deploy(bytes32 salt, IPoolManager manager) external returns (NectarHook) {
        return new NectarHook{salt: salt}(manager, 10_000, address(0), Currency.wrap(address(0)));
    }
}

/// TEST ONLY: fresh manager and upstream test routers, never production infrastructure.
/// Every invocation deploys a new isolated fixture. Simulate before broadcasting.
contract V4Rehearsal is Script {
    using PoolIdLibrary for PoolKey;
    uint160 constant FLAGS = Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
        | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;
    PoolManager public manager;
    NectarHook public hook;
    RehearsalToken public token;
    PoolSwapTest public router;
    PoolModifyLiquidityTest public liquidityRouter;
    PoolKey public key;

    function run() external {
        rehearse(vm.envAddress("OWNER"), vm.envAddress("CARRIER"));
    }

    /// Same as run(), with the addresses passed in rather than read from the
    /// environment (tests use this so parallel runs don't share env vars).
    function rehearse(address owner, address carrier) public {
        require(block.chainid == 46630 || block.chainid == 31337, "test chains only");
        require(owner != address(0) && carrier != address(0) && owner != carrier, "distinct owner and carrier required");
        require(owner.balance >= 0.001 ether, "need 0.001 test ETH plus gas");

        vm.startBroadcast(owner);
        manager = new PoolManager(owner);
        token = new RehearsalToken(owner);
        router = new PoolSwapTest(manager);
        liquidityRouter = new PoolModifyLiquidityTest(manager);
        RehearsalHookFactory factory = new RehearsalHookFactory();
        bytes32 salt = mine(address(factory), keccak256(abi.encodePacked(type(NectarHook).creationCode, abi.encode(manager, uint24(10_000), address(0), address(0)))));
        hook = factory.deploy(salt, manager);
        key = PoolKey(Currency.wrap(address(0)), Currency.wrap(address(token)), 3000, 60, IHooks(address(hook)));
        hook.createPool(key, uint160(1 << 96), owner);
        require(hook.creatorOf(key.toId()) == owner, "wrong creator");
        hook.postNectar(key, INectar.Terms(2500, 500, 7 days));
        token.approve(address(liquidityRouter), 0.001 ether);
        liquidityRouter.modifyLiquidity{value: 0.001 ether}(
            key, ModifyLiquidityParams(-887220, 887220, int256(0.001 ether), bytes32(0)), ""
        );
        token.approve(address(liquidityRouter), 0);

        uint256 buy = 0.00001 ether;
        router.swap{value: buy}(key, SwapParams(true, -int256(buy), TickMath.MIN_SQRT_PRICE + 1),
            PoolSwapTest.TestSettings(false, false), abi.encode(carrier));
        require(hook.nectarOwed(address(0), carrier) == buy * 2500 / 1e6 - 1, "buy bounty mismatch");

        // Sell a fixed tiny amount, comfortably covered by the preceding buy.
        uint256 sell = 0.000001 ether;
        token.approve(address(router), sell);
        uint256 creditBefore = hook.nectarOwed(address(0), carrier);
        router.swap(key, SwapParams(false, -int256(sell), TickMath.MAX_SQRT_PRICE - 1),
            PoolSwapTest.TestSettings(false, false), abi.encode(carrier));
        require(hook.nectarOwed(address(0), carrier) > creditBefore, "missing sell bounty");
        require(token.allowance(owner, address(router)) == 0, "unspent approval");
        require(token.balanceOf(address(router)) == 0, "router retained tokens");

        uint256 owed = hook.nectarOwed(address(0), carrier);
        uint256 beforeBalance = carrier.balance;
        hook.claimNectar(address(0), carrier);
        require(carrier.balance - beforeBalance == owed, "payout mismatch");
        require(hook.nectarOwed(address(0), carrier) == 0, "unclaimed bounty");
        require(address(hook).balance == hook.creatorOutstanding() + hook.nectarOutstanding(address(0)), "accounting mismatch");
        vm.stopBroadcast();

        console2.log("TEST ONLY PoolManager", address(manager));
        console2.log("NectarHook", address(hook));
        console2.log("Test token", address(token));
        console2.log("Test swap router", address(router));
        console2.log("Test liquidity router", address(liquidityRouter));
        console2.log("Market ID"); console2.logBytes32(PoolId.unwrap(key.toId()));
        console2.log("Carrier payout (wei)", owed);
        console2.log("PASS: buy, sell, claim, accounting");
    }

    function mine(address factory, bytes32 initHash) public pure returns (bytes32) {
        for (uint256 i; i < 500_000; ++i) {
            address at = address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), factory, bytes32(i), initHash)))));
            if ((uint160(at) & Hooks.ALL_HOOK_MASK) == FLAGS) return bytes32(i);
        }
        revert("salt search exhausted");
    }
}
