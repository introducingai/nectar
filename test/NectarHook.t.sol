// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Deployers} from "@uniswap/v4-core/test/utils/Deployers.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {CustomRevert} from "@uniswap/v4-core/src/libraries/CustomRevert.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {LPFeeLibrary} from "@uniswap/v4-core/src/libraries/LPFeeLibrary.sol";
import {INectar} from "../src/INectar.sol";
import {NectarHook} from "../src/v4/NectarHook.sol";

contract NectarHookTest is Test, Deployers {
    using PoolIdLibrary for PoolKey;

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
        deployCodeTo("NectarHook.sol:NectarHook", abi.encode(manager, FEE, address(0), address(0)), at);
        hook = NectarHook(payable(at));

        poolA = _createPool(hook, tokenA, 3000, address(this));
        poolB = _createPool(hook, tokenB, 3000, address(this));
        idA = PoolId.unwrap(poolA.toId());
        idB = PoolId.unwrap(poolB.toId());

        hook.postNectar(poolA, INectar.Terms(2_500, 500, 7 days));
        hook.postNectar(poolB, INectar.Terms(5_000, 0, 1 days));
    }

    function _createPool(NectarHook h, Currency token, uint24 lpFee, address creator)
        internal
        returns (PoolKey memory key)
    {
        key = PoolKey(CurrencyLibrary.ADDRESS_ZERO, token, lpFee, int24(lpFee / 50), IHooks(address(h)));
        h.createPool(key, SQRT_PRICE_1_1, creator);
        modifyLiquidityRouter.modifyLiquidity{value: 1 ether}(key, LIQUIDITY_PARAMS, ZERO_BYTES);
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
        assertEq(hook.creatorOwed(PoolId.wrap(idA)), amt / 100 - amt * 2_500 / 1e6);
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
        assertEq(hook.creatorOwed(PoolId.wrap(idA)), amt / 100, "creator keeps whole fee");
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
        assertEq(hook.creatorOwed(PoolId.wrap(idA)), amt / 100);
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
        vm.expectRevert(NectarHook.NoQuoteInPool.selector);
        hook.createPool(PoolKey(tokenA, tokenB, 3000, 60, IHooks(address(hook))), SQRT_PRICE_1_1, address(this));
        // and the direct route is closed too
        vm.expectRevert(
            abi.encodeWithSelector(
                CustomRevert.WrappedError.selector,
                address(hook),
                IHooks.afterInitialize.selector,
                abi.encodeWithSelector(NectarHook.InitializeThroughHook.selector),
                abi.encodeWithSelector(Hooks.HookCallFailed.selector)
            )
        );
        initPool(tokenA, tokenB, IHooks(address(hook)), 3000, SQRT_PRICE_1_1);
    }

    // ------------------------------------------------- pool control (17 Dec audit)

    /// Nobody can bypass createPool by calling the PoolManager directly.
    function test_directInitialiseIsRefused() public {
        vm.expectRevert(
            abi.encodeWithSelector(
                CustomRevert.WrappedError.selector,
                address(hook),
                IHooks.afterInitialize.selector,
                abi.encodeWithSelector(NectarHook.InitializeThroughHook.selector),
                abi.encodeWithSelector(Hooks.HookCallFailed.selector)
            )
        );
        initPool(CurrencyLibrary.ADDRESS_ZERO, tokenA, IHooks(address(hook)), 500, SQRT_PRICE_1_1);
    }

    /// A router or factory names the owner; it never becomes the creator itself.
    function test_createPoolNamesTheCreatorNotTheCaller() public {
        address router = makeAddr("router");
        address owner = makeAddr("owner");
        PoolKey memory key = PoolKey(CurrencyLibrary.ADDRESS_ZERO, tokenA, 500, 10, IHooks(address(hook)));
        vm.prank(router);
        hook.createPool(key, SQRT_PRICE_1_1, owner);
        assertEq(hook.creatorOf(key.toId()), owner);
        vm.prank(router);
        vm.expectRevert(NectarHook.NotCreator.selector);
        hook.postNectar(key, INectar.Terms(1_000, 0, 0));
        vm.prank(owner);
        hook.postNectar(key, INectar.Terms(1_000, 0, 0));
    }

    function test_createPoolRefusesNoCreatorOrAnotherHook() public {
        vm.expectRevert(NectarHook.NoCreator.selector);
        hook.createPool(PoolKey(CurrencyLibrary.ADDRESS_ZERO, tokenA, 500, 10, IHooks(address(hook))), SQRT_PRICE_1_1, address(0));
        vm.expectRevert(NectarHook.WrongHook.selector);
        hook.createPool(PoolKey(CurrencyLibrary.ADDRESS_ZERO, tokenA, 500, 10, IHooks(address(0))), SQRT_PRICE_1_1, address(this));
    }

    /// With a launcher set, an outsider cannot take a token's pool first.
    function test_launcherModeBlocksSquatters() public {
        address launcher = makeAddr("launcher");
        address squatter = makeAddr("squatter");
        uint160 flags = Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
            | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;
        address at = address(flags ^ (0x5555 << 144));
        deployCodeTo("NectarHook.sol:NectarHook", abi.encode(manager, FEE, launcher, address(0)), at);
        NectarHook gated = NectarHook(payable(at));
        PoolKey memory key = PoolKey(CurrencyLibrary.ADDRESS_ZERO, tokenA, 3000, 60, IHooks(at));

        vm.prank(squatter);
        vm.expectRevert(NectarHook.NotLauncher.selector);
        gated.createPool(key, SQRT_PRICE_1_1, squatter);

        address owner = makeAddr("owner");
        vm.prank(launcher);
        gated.createPool(key, SQRT_PRICE_1_1, owner);
        assertEq(gated.creatorOf(key.toId()), owner);
        assertEq(gated.launcher(), launcher);
    }

    function test_creatorCollects() public {
        uint256 amt = 0.001 ether;
        swapNativeInput(poolA, true, -int256(amt), _carried(), amt);
        uint256 owed = hook.creatorOwed(PoolId.wrap(idA));
        vm.prank(carrier);
        vm.expectRevert(NectarHook.NotCreator.selector);
        hook.claimCreator(poolA);
        uint256 before = address(this).balance;
        hook.claimCreator(poolA);
        assertEq(address(this).balance - before, owed);
        _solvent();
    }

    // ------------------------------------------------- review 2026-11-13 fixes

    /// Factory stand-in: initialises a pool, then hands control to the owner.
    function test_initialiserHandsControlToTheIntendedOwner() public {
        address owner = makeAddr("owner");
        // this test contract named itself creator of poolA, so it plays the factory
        assertEq(hook.creatorOf(PoolId.wrap(idA)), address(this));

        uint256 amt = 0.001 ether;
        swapNativeInput(poolA, true, -int256(amt), ZERO_BYTES, amt);
        uint256 accrued = hook.creatorOwed(PoolId.wrap(idA));
        assertEq(accrued, amt / 100);

        vm.prank(owner);
        vm.expectRevert(NectarHook.NotOffered.selector);
        hook.acceptCreator(poolA);

        hook.offerCreator(poolA, owner);
        assertEq(hook.creatorOf(PoolId.wrap(idA)), address(this), "offer alone must not move control");
        vm.prank(owner);
        hook.acceptCreator(poolA);
        assertEq(hook.creatorOf(PoolId.wrap(idA)), owner);
        assertEq(hook.pendingCreatorOf(PoolId.wrap(idA)), address(0));

        // the old controller is locked out; terms and unclaimed fees stayed with the pool
        vm.expectRevert(NectarHook.NotCreator.selector);
        hook.postNectar(poolA, INectar.Terms(5_000, 500, 7 days));
        vm.expectRevert(NectarHook.NotCreator.selector);
        hook.claimCreator(poolA);
        assertEq(hook.nectarTerms(idA).buyPips, 2_500);
        vm.prank(owner);
        assertEq(hook.claimCreator(poolA), accrued);
        assertEq(owner.balance, accrued);
        _solvent();
    }

    function test_nobodyCanAcceptWithoutAnOffer() public {
        vm.prank(address(0));
        vm.expectRevert(NectarHook.NotOffered.selector);
        hook.acceptCreator(poolA);
        vm.prank(carrier);
        vm.expectRevert(NectarHook.NotCreator.selector);
        hook.offerCreator(poolA, carrier);
    }

    /// The hook fee is paid on top of the pool's LP fee. A hooked pool gives
    /// the trader exactly what an identical unhooked pool gives for 1% less ETH.
    function test_hookFeeIsAddedToTheLpFee() public {
        (PoolKey memory bare,) =
            initPoolAndAddLiquidityETH(CurrencyLibrary.ADDRESS_ZERO, tokenA, IHooks(address(0)), 3000, SQRT_PRICE_1_1, 1 ether);
        uint256 amt = 0.001 ether;
        BalanceDelta hooked = swapNativeInput(poolA, true, -int256(amt), ZERO_BYTES, amt);
        BalanceDelta plain = swapNativeInput(bare, true, -int256(amt - amt / 100), ZERO_BYTES, amt);
        assertEq(hooked.amount1(), plain.amount1(), "tokens out");
        assertEq(-hooked.amount0(), -plain.amount0() + int128(int256(amt / 100)), "ETH in = pool input + hook fee");

        (uint24 hookFee, uint24 lpFee, bool dyn) = hook.feesOf(poolA);
        assertEq(hookFee, FEE);
        assertEq(lpFee, 3000);
        assertFalse(dyn);
    }

    function _limited(bool zeroForOne, int256 amountSpecified, uint256 value, bytes memory data)
        internal
        returns (BalanceDelta)
    {
        // a price limit 0.01% away: far too close for these sizes to fill
        uint160 limit = zeroForOne ? SQRT_PRICE_1_1 - SQRT_PRICE_1_1 / 20_000 : SQRT_PRICE_1_1 + SQRT_PRICE_1_1 / 20_000;
        return swapRouter.swap{value: value}(
            poolA,
            SwapParams({zeroForOne: zeroForOne, amountSpecified: amountSpecified, sqrtPriceLimitX96: limit}),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            data
        );
    }

    /// What the PoolManager surfaces when the hook's afterSwap reverts with
    /// PartialFill. Asserting the whole payload means no other failure
    /// (slippage, settlement, a different hook error) can satisfy the test.
    function _wrappedPartialFill() internal view returns (bytes memory) {
        return abi.encodeWithSelector(
            CustomRevert.WrappedError.selector,
            address(hook),
            IHooks.afterSwap.selector,
            abi.encodeWithSelector(NectarHook.PartialFill.selector),
            abi.encodeWithSelector(Hooks.HookCallFailed.selector)
        );
    }

    function test_partialFillRevertsWhenEthIsTheNamedSide() public {
        // exact-input buy: 0.004 ETH named, limit allows only a fraction
        vm.expectRevert(_wrappedPartialFill());
        this.limitedExternal(true, -int256(0.004 ether), 0.004 ether);
        // exact-output sell: 0.004 ETH named as output
        vm.expectRevert(_wrappedPartialFill());
        this.limitedExternal(false, int256(0.004 ether), 0);
        assertEq(address(hook).balance, 0, "no fee kept from a reverted swap");
    }

    function limitedExternal(bool zeroForOne, int256 amountSpecified, uint256 value) external {
        _limited(zeroForOne, amountSpecified, value, _carried());
    }

    function test_partialFillChargesOnlyWhatTradedWhenEthIsTheOtherSide() public {
        // exact-output buy: ask for far more tokens than the limit allows
        BalanceDelta d = _limited(true, int256(0.004 ether), 0.01 ether, _carried());
        assertLt(uint256(uint128(d.amount1())), 0.004 ether, "setup: swap should fill partly");
        uint256 paid = uint256(uint128(-d.amount0()));
        uint256 fee = address(hook).balance;
        uint256 traded = paid - fee;
        assertEq(fee, traded / 100, "fee follows executed ETH");
        assertEq(hook.nectarOwed(ETH, carrier), traded * 2_500 / 1e6 - 1);
        _solvent();

        // exact-input sell: offer far more tokens than the limit allows
        uint256 before = address(hook).balance;
        uint256 ethBefore = address(this).balance;
        d = _limited(false, -int256(0.004 ether), 0, _carried());
        assertLt(uint256(uint128(-d.amount1())), 0.004 ether, "setup: swap should fill partly");
        uint256 got = address(this).balance - ethBefore;
        fee = address(hook).balance - before;
        assertEq(fee, (got + fee) / 100);
        _solvent();
    }

    function test_fullFillStillWorksWithAPriceLimitSet() public {
        // same limit, a size small enough to fill inside it
        BalanceDelta d = _limited(true, -int256(0.00001 ether), 0.00001 ether, _carried());
        assertEq(uint256(uint128(-d.amount0())), 0.00001 ether);
        _solvent();
    }

    function test_dirtyAddressWordMeansNoCarrierAndNoRevert() public {
        uint256 amt = 0.001 ether;
        bytes memory dirty = abi.encodePacked(bytes12(0x0000000000000000000000ff), carrier);
        assertEq(dirty.length, 32);
        swapNativeInput(poolA, true, -int256(amt), dirty, amt);
        assertEq(hook.nectarOutstanding(ETH), 0);
        assertEq(hook.creatorOwed(PoolId.wrap(idA)), amt / 100);
    }

    function test_constructorRefusesBadConfig() public {
        vm.expectRevert(NectarHook.FeeOutOfRange.selector);
        new NectarHook(manager, 100_001, address(0), Currency.wrap(address(0)));
        vm.expectRevert(NectarHook.FeeOutOfRange.selector);
        new NectarHook(manager, 0, address(0), Currency.wrap(address(0)));
        vm.expectRevert(NectarHook.NoManager.selector);
        new NectarHook(IPoolManager(makeAddr("not a contract")), 10_000, address(0), Currency.wrap(address(0)));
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

    function test_refusesStrayEthButTakesTheManagersFee() public {
        (bool ok,) = address(hook).call{value: 1}("");
        assertFalse(ok, "stray ETH would be stuck");
        vm.deal(address(manager), 1 ether);
        vm.prank(address(manager));
        (ok,) = address(hook).call{value: 1}("");
        assertTrue(ok, "the manager pays native fees");
    }

    function test_refusesDynamicFeePools() public {
        PoolKey memory dyn = PoolKey(
            CurrencyLibrary.ADDRESS_ZERO, tokenA, LPFeeLibrary.DYNAMIC_FEE_FLAG, 60, IHooks(address(hook))
        );
        vm.expectRevert(NectarHook.DynamicFeeNotSupported.selector);
        hook.createPool(dyn, SQRT_PRICE_1_1, address(this));
    }

    function test_refusesAQuoteWithNoCode() public {
        vm.expectRevert(NectarHook.BadQuote.selector);
        new NectarHook(manager, 10_000, address(0), Currency.wrap(makeAddr("not a token")));
    }

    function test_unusedCallbacksRevert() public {
        ModifyLiquidityParams memory m;
        BalanceDelta z;
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.beforeInitialize(address(0), poolA, 0);
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.beforeAddLiquidity(address(0), poolA, m, "");
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.afterAddLiquidity(address(0), poolA, m, z, z, "");
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.beforeRemoveLiquidity(address(0), poolA, m, "");
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.afterRemoveLiquidity(address(0), poolA, m, z, z, "");
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.beforeDonate(address(0), poolA, 0, 0, "");
        vm.expectRevert(NectarHook.HookNotImplemented.selector);
        hook.afterDonate(address(0), poolA, 0, 0, "");
        vm.expectRevert(NectarHook.NotManager.selector);
        hook.afterInitialize(address(0), poolA, 0, 0);
    }
}
