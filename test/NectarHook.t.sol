// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Deployers} from "@uniswap/v4-core/test/utils/Deployers.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {INectar} from "../src/INectar.sol";
import {NectarHook} from "../src/v4/NectarHook.sol";

contract NectarHookTest is Test, Deployers {
    uint24 constant FEE = 10_000; // 1% hook fee
    address constant ETH = address(0);
    address carrier = makeAddr("carrier");

    NectarHook hook;
    PoolKey poolA;
    PoolKey poolB;
    bytes32 idA;
    bytes32 idB;
    Currency tokenA;
    Currency tokenB;

    function setUp() public {
        deployFreshManagerAndRouters();
        (tokenA, tokenB) = deployMintAndApprove2Currencies();

        uint160 flags = Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
            | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;
        address at = address(flags ^ (0x4444 << 144));
        deployCodeTo("NectarHook.sol:NectarHook", abi.encode(manager, FEE), at);
        hook = NectarHook(payable(at));

        PoolId a;
        PoolId b;
        (poolA, a) = initPoolAndAddLiquidityETH(CurrencyLibrary.ADDRESS_ZERO, tokenA, IHooks(at), 3000, SQRT_PRICE_1_1, 1 ether);
        (poolB, b) = initPoolAndAddLiquidityETH(CurrencyLibrary.ADDRESS_ZERO, tokenB, IHooks(at), 3000, SQRT_PRICE_1_1, 1 ether);
        idA = PoolId.unwrap(a);
        idB = PoolId.unwrap(b);

        hook.postNectar(poolA, INectar.Terms(2_500, 500, 7 days));
        hook.postNectar(poolB, INectar.Terms(5_000, 0, 1 days));
    }

    function _carried() internal view returns (bytes memory) {
        return abi.encode(carrier);
    }

    function _solvent() internal view {
        assertEq(address(hook).balance, hook.creatorOutstanding() + hook.nectarOutstanding(ETH), "hook solvency");
    }

    function test_oneHookManyMarkets() public view {
        assertEq(hook.creatorOf(PoolId.wrap(idA)), address(this));
        assertEq(hook.nectarTerms(idA).buyPips, 2_500);
        assertEq(hook.nectarTerms(idA).sellPips, 500);
        assertEq(hook.nectarTerms(idB).buyPips, 5_000);
        assertEq(hook.nectarTerms(idB).notice, 1 days);
        assertEq(hook.nectarTerms(bytes32(uint256(1))).buyPips, 0, "unknown market pays nothing");
        assertEq(hook.nectarToken(idA), ETH);
    }

    function test_buyExactInCreditsCarrier() public {
        uint256 amt = 0.001 ether;
        swapNativeInput(poolA, true, -int256(amt), _carried(), amt);
        assertEq(address(hook).balance, amt / 100, "fee is 1% of ETH in");
        assertEq(hook.nectarOwed(ETH, carrier), amt * 2_500 / 1e6 - 1);
        assertEq(hook.creatorOwed(address(this)), amt / 100 - amt * 2_500 / 1e6);
        _solvent();
    }

    function test_sellExactInPaysSellRate() public {
        uint256 before = address(this).balance;
        BalanceDelta d = swap(poolA, false, -int256(0.001 ether), _carried());
        uint256 received = address(this).balance - before;
        uint256 fee = address(hook).balance;
        assertEq(uint256(uint128(d.amount0())), received);
        uint256 gross = received + fee;
        assertEq(fee, gross / 100, "fee is 1% of ETH out");
        assertEq(hook.nectarOwed(ETH, carrier), gross * 500 / 1e6 - 1);
        _solvent();
    }

    function test_traderPriceIgnoresCarrier() public {
        uint256 amt = 0.001 ether;
        uint256 snap = vm.snapshotState();
        BalanceDelta withCarrier = swapNativeInput(poolA, true, -int256(amt), _carried(), amt);
        vm.revertToState(snap);
        BalanceDelta without = swapNativeInput(poolA, true, -int256(amt), ZERO_BYTES, amt);
        assertEq(withCarrier.amount0(), without.amount0());
        assertEq(withCarrier.amount1(), without.amount1());
        assertEq(hook.nectarOutstanding(ETH), 0);
        assertEq(hook.creatorOwed(address(this)), amt / 100, "creator keeps whole fee");
    }

    function test_exactOutputSwapsBothWays() public {
        // buy an exact amount of tokens: ETH is unspecified, fee comes on top
        swapNativeInput(poolA, true, int256(0.0005 ether), _carried(), 0.01 ether);
        uint256 afterBuy = address(hook).balance;
        assertGt(afterBuy, 0);
        // sell for an exact amount of ETH: ETH is specified
        uint256 before = address(this).balance;
        swap(poolA, false, int256(0.0002 ether), _carried());
        assertEq(address(this).balance - before, 0.0002 ether, "exact ETH out not honoured");
        assertEq(address(hook).balance - afterBuy, 0.0002 ether / 100);
        _solvent();
    }

    function test_marketsPayTheirOwnRateAndOneClaimCoversBoth() public {
        uint256 amt = 0.001 ether;
        swapNativeInput(poolA, true, -int256(amt), _carried(), amt);
        swapNativeInput(poolB, true, -int256(amt), _carried(), amt);
        uint256 expected = amt * 2_500 / 1e6 + amt * 5_000 / 1e6 - 1;
        assertEq(hook.nectarOwed(ETH, carrier), expected);
        assertEq(hook.claimNectar(ETH, carrier), expected);
        assertEq(carrier.balance, expected);
        _solvent();
    }

    function test_unreadableHookDataMeansNoCarrier() public {
        uint256 amt = 0.001 ether;
        swapNativeInput(poolA, true, -int256(amt), hex"deadbeef", amt);
        assertEq(hook.nectarOutstanding(ETH), 0);
        assertEq(hook.creatorOwed(address(this)), amt / 100);
    }

    function test_onlyCreatorPostsAndBountyCappedAtFee() public {
        vm.prank(carrier);
        vm.expectRevert(NectarHook.NotCreator.selector);
        hook.postNectar(poolA, INectar.Terms(0, 0, 0));
        vm.expectRevert(NectarHook.BountyAboveFee.selector);
        hook.postNectar(poolA, INectar.Terms(FEE + 1, 0, 7 days));
    }

    function test_cutOnOnePoolWaitsAndLeavesTheOtherAlone() public {
        hook.postNectar(poolA, INectar.Terms(0, 0, 7 days));
        assertEq(hook.nectarTerms(idA).buyPips, 2_500);
        vm.warp(block.timestamp + 7 days);
        assertEq(hook.nectarTerms(idA).buyPips, 0);
        assertEq(hook.nectarTerms(idB).buyPips, 5_000);
    }

    function test_poolWithoutNativeQuoteIsRefused() public {
        vm.expectRevert();
        initPool(tokenA, tokenB, IHooks(address(hook)), 3000, SQRT_PRICE_1_1);
    }

    function test_creatorCollects() public {
        uint256 amt = 0.001 ether;
        swapNativeInput(poolA, true, -int256(amt), _carried(), amt);
        uint256 owed = hook.creatorOwed(address(this));
        uint256 before = address(this).balance;
        hook.claimCreator(address(this));
        assertEq(address(this).balance - before, owed);
        _solvent();
    }

    function testFuzz_solventUnderRandomSwaps(uint256 seed) public {
        for (uint256 i; i < 12; ++i) {
            seed = uint256(keccak256(abi.encode(seed, i)));
            PoolKey memory k = seed % 2 == 0 ? poolA : poolB;
            bool buy = (seed >> 8) % 2 == 0;
            bool exactIn = (seed >> 16) % 2 == 0;
            uint256 amt = bound(seed >> 24, 1e9, 0.0003 ether);
            bytes memory data = (seed >> 4) % 3 == 0 ? ZERO_BYTES : _carried();
            if (buy) {
                swapNativeInput(k, true, exactIn ? -int256(amt) : int256(amt), data, 0.01 ether);
            } else {
                swap(k, false, exactIn ? -int256(amt) : int256(amt), data);
            }
            if ((seed >> 32) % 5 == 0) hook.claimNectar(ETH, carrier);
            _solvent();
        }
    }
}
