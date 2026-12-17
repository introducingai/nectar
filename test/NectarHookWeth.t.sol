// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Deployers} from "@uniswap/v4-core/test/utils/Deployers.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {CustomRevert} from "@uniswap/v4-core/src/libraries/CustomRevert.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams, ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {MockERC20} from "solmate/src/test/utils/mocks/MockERC20.sol";
import {INectar} from "../src/INectar.sol";
import {NectarHook} from "../src/v4/NectarHook.sol";

/// The hook with an ERC-20 quote (WETH). Run twice: once with WETH sorting as
/// currency0 and once as currency1, since an ERC-20 quote can be either.
abstract contract NectarHookWethBase is Test, Deployers {
    using PoolIdLibrary for PoolKey;

    uint24 constant FEE = 10_000; // 1% hook fee
    address carrier = makeAddr("carrier");
    address creator = makeAddr("creator");

    NectarHook hook;
    MockERC20 weth;
    MockERC20 coin;
    bytes32 id;
    bool quoteIs0;

    /// Where WETH sits relative to the traded coin.
    function _wethAt() internal pure virtual returns (address);

    function setUp() public {
        deployFreshManagerAndRouters();

        address coinAt = address(0x8000000000000000000000000000000000000001);
        deployCodeTo("MockERC20.sol:MockERC20", abi.encode("Wrapped Ether", "WETH", 18), _wethAt());
        deployCodeTo("MockERC20.sol:MockERC20", abi.encode("Coin", "COIN", 18), coinAt);
        weth = MockERC20(_wethAt());
        coin = MockERC20(coinAt);
        quoteIs0 = address(weth) < address(coin);

        address[2] memory spenders = [address(swapRouter), address(modifyLiquidityRouter)];
        for (uint256 i; i < 2; ++i) {
            weth.approve(spenders[i], type(uint256).max);
            coin.approve(spenders[i], type(uint256).max);
        }
        weth.mint(address(this), 1_000 ether);
        coin.mint(address(this), 1_000 ether);

        uint160 flags = Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.AFTER_SWAP_FLAG
            | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;
        address at = address(flags ^ (0x4444 << 144));
        deployCodeTo("NectarHook.sol:NectarHook", abi.encode(manager, FEE, address(0), address(weth)), at);
        hook = NectarHook(payable(at));

        (Currency c0, Currency c1) = quoteIs0
            ? (Currency.wrap(address(weth)), Currency.wrap(address(coin)))
            : (Currency.wrap(address(coin)), Currency.wrap(address(weth)));
        key = PoolKey(c0, c1, 3000, 60, IHooks(address(hook)));
        hook.createPool(key, SQRT_PRICE_1_1, creator);
        // deep enough that every swap below fills completely unless a test
        // sets a price limit on purpose
        modifyLiquidityRouter.modifyLiquidity(
            key, ModifyLiquidityParams({tickLower: -6000, tickUpper: 6000, liquidityDelta: 100 ether, salt: 0}), ZERO_BYTES
        );
        id = PoolId.unwrap(key.toId());

        vm.prank(creator);
        hook.postNectar(key, INectar.Terms(2_500, 500, 7 days));
    }

    // ---------------------------------------------------------------- helpers

    /// A buy spends WETH; a sell receives it.
    function _swap(bool buy, int256 amountSpecified, bytes memory data) internal returns (BalanceDelta) {
        bool zeroForOne = buy == quoteIs0;
        return swapRouter.swap(
            key,
            SwapParams({
                zeroForOne: zeroForOne,
                amountSpecified: amountSpecified,
                sqrtPriceLimitX96: zeroForOne ? MIN_PRICE_LIMIT : MAX_PRICE_LIMIT
            }),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            data
        );
    }

    function _limited(bool buy, int256 amountSpecified) internal returns (BalanceDelta) {
        bool zeroForOne = buy == quoteIs0;
        uint160 limit =
            zeroForOne ? SQRT_PRICE_1_1 - SQRT_PRICE_1_1 / 20_000 : SQRT_PRICE_1_1 + SQRT_PRICE_1_1 / 20_000;
        return swapRouter.swap(
            key,
            SwapParams({zeroForOne: zeroForOne, amountSpecified: amountSpecified, sqrtPriceLimitX96: limit}),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            abi.encode(carrier)
        );
    }

    function limitedExternal(bool buy, int256 amountSpecified) external {
        _limited(buy, amountSpecified);
    }

    function _quoteMoved(BalanceDelta d) internal view returns (int128) {
        return quoteIs0 ? d.amount0() : d.amount1();
    }

    function _held() internal view returns (uint256) {
        return weth.balanceOf(address(hook));
    }

    function _solvent() internal view {
        assertEq(
            _held(), hook.creatorOutstanding() + hook.nectarOutstanding(address(weth)), "hook solvency in WETH"
        );
        assertEq(address(hook).balance, 0, "no ETH in a WETH hook");
    }

    // ------------------------------------------------------------------ tests

    function test_setupSortsAsIntended() public view virtual;

    function test_bountiesArePaidInWeth() public view {
        assertEq(Currency.unwrap(hook.quote()), address(weth));
        assertEq(hook.nectarToken(id), address(weth));
    }

    function test_buyExactInChargesWethIn() public {
        uint256 amt = 0.001 ether;
        _swap(true, -int256(amt), abi.encode(carrier));
        assertEq(_held(), amt / 100, "fee is 1% of WETH in");
        assertEq(hook.nectarOwed(address(weth), carrier), amt * 2_500 / 1e6 - 1);
        assertEq(hook.creatorOwed(PoolId.wrap(id)), amt / 100 - amt * 2_500 / 1e6);
        _solvent();
    }

    function test_sellExactInChargesWethOut() public {
        uint256 before = weth.balanceOf(address(this));
        BalanceDelta d = _swap(false, -int256(0.001 ether), abi.encode(carrier));
        uint256 received = weth.balanceOf(address(this)) - before;
        assertEq(uint256(uint128(_quoteMoved(d))), received);
        uint256 fee = _held();
        uint256 gross = received + fee;
        assertEq(fee, gross / 100, "fee is 1% of WETH out");
        assertEq(hook.nectarOwed(address(weth), carrier), gross * 500 / 1e6 - 1);
        _solvent();
    }

    function test_exactOutputSwapsBothWays() public {
        // buy an exact amount of coin: WETH is unspecified, fee comes on top
        uint256 before = weth.balanceOf(address(this));
        BalanceDelta d = _swap(true, int256(0.0005 ether), abi.encode(carrier));
        uint256 paid = before - weth.balanceOf(address(this));
        assertEq(paid, uint256(uint128(-_quoteMoved(d))));
        uint256 afterBuy = _held();
        assertEq(afterBuy, (paid - afterBuy) / 100, "fee is 1% of the WETH that traded");

        // sell for an exact amount of WETH: WETH is specified
        before = weth.balanceOf(address(this));
        _swap(false, int256(0.0002 ether), abi.encode(carrier));
        assertEq(weth.balanceOf(address(this)) - before, 0.0002 ether, "exact WETH out not honoured");
        assertEq(_held() - afterBuy, 0.0002 ether / 100);
        _solvent();
    }

    function test_traderPriceIgnoresCarrier() public {
        uint256 snap = vm.snapshotState();
        BalanceDelta withCarrier = _swap(true, -int256(0.001 ether), abi.encode(carrier));
        vm.revertToState(snap);
        BalanceDelta without = _swap(true, -int256(0.001 ether), ZERO_BYTES);
        assertEq(withCarrier.amount0(), without.amount0());
        assertEq(withCarrier.amount1(), without.amount1());
        assertEq(hook.nectarOutstanding(address(weth)), 0);
    }

    function test_partialFillRevertsWhenWethIsTheNamedSide() public {
        bytes memory wrapped = abi.encodeWithSelector(
            CustomRevert.WrappedError.selector,
            address(hook),
            IHooks.afterSwap.selector,
            abi.encodeWithSelector(NectarHook.PartialFill.selector),
            abi.encodeWithSelector(Hooks.HookCallFailed.selector)
        );
        vm.expectRevert(wrapped);
        this.limitedExternal(true, -int256(0.5 ether)); // exact-input buy
        vm.expectRevert(wrapped);
        this.limitedExternal(false, int256(0.5 ether)); // exact-output sell
        assertEq(_held(), 0, "no fee kept from a reverted swap");
    }

    function test_partialFillChargesOnlyWhatTradedWhenWethIsTheOtherSide() public {
        uint256 before = weth.balanceOf(address(this));
        BalanceDelta d = _limited(true, int256(0.5 ether)); // exact-output buy
        int128 got = quoteIs0 ? d.amount1() : d.amount0();
        assertLt(uint256(uint128(got)), 0.5 ether, "setup: swap should fill partly");
        uint256 paid = before - weth.balanceOf(address(this));
        uint256 fee = _held();
        assertGt(fee, 0);
        assertEq(fee, (paid - fee) / 100, "fee follows executed WETH");
        _solvent();
    }

    function test_claimsPayWeth() public {
        _swap(true, -int256(0.01 ether), abi.encode(carrier));
        _swap(false, -int256(0.01 ether), abi.encode(carrier));
        uint256 owed = hook.nectarOwed(address(weth), carrier);
        assertGt(owed, 0);
        assertEq(hook.claimNectar(address(weth), carrier), owed);
        assertEq(weth.balanceOf(carrier), owed);
        assertEq(hook.claimNectar(address(0), carrier), 0, "nothing owed in ETH");

        uint256 creatorDue = hook.creatorOwed(PoolId.wrap(id));
        vm.prank(creator);
        assertEq(hook.claimCreator(key), creatorDue);
        assertEq(weth.balanceOf(creator), creatorDue);
        _solvent();
        assertEq(_held(), 1, "only the carrier's retained unit is left");
    }

    function test_refusesPoolsWithoutWeth() public {
        // a native-ETH pool on a WETH hook
        PoolKey memory native = PoolKey(CurrencyLibrary.ADDRESS_ZERO, Currency.wrap(address(coin)), 3000, 60, key.hooks);
        vm.expectRevert(NectarHook.NoQuoteInPool.selector);
        hook.createPool(native, SQRT_PRICE_1_1, creator);
    }

    function test_refusesStrayEth() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(hook).call{value: 1}("");
        assertFalse(ok, "a WETH hook takes no ETH");
        vm.prank(address(manager));
        vm.deal(address(manager), 1 ether);
        (ok,) = address(hook).call{value: 1}("");
        assertFalse(ok, "not even from the manager");
    }

    /// forge-config: default.fuzz.runs = 64
    function testFuzz_staysSolventInWeth(uint256 seed) public {
        for (uint256 i; i < 6; ++i) {
            uint256 r = uint256(keccak256(abi.encode(seed, i)));
            uint256 amt = 1e9 + r % 0.002 ether;
            bool buy = r & 1 == 0;
            bool exactIn = r & 2 == 0;
            bytes memory data = r & 4 == 0 ? abi.encode(carrier) : ZERO_BYTES;
            _swap(buy, exactIn ? -int256(amt) : int256(amt), data);
            _solvent();
        }
        hook.claimNectar(address(weth), carrier);
        vm.prank(creator);
        hook.claimCreator(key);
        _solvent();
    }
}

contract NectarHookWethAsCurrency0Test is NectarHookWethBase {
    function _wethAt() internal pure override returns (address) {
        return address(0x1000000000000000000000000000000000000001);
    }

    function test_setupSortsAsIntended() public view override {
        assertTrue(quoteIs0);
        assertEq(Currency.unwrap(key.currency0), address(weth));
    }
}

contract NectarHookWethAsCurrency1Test is NectarHookWethBase {
    function _wethAt() internal pure override returns (address) {
        return address(0xF000000000000000000000000000000000000001);
    }

    function test_setupSortsAsIntended() public view override {
        assertFalse(quoteIs0);
        assertEq(Currency.unwrap(key.currency1), address(weth));
    }
}
