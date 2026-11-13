// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {INectar} from "../src/INectar.sol";
import {NectarCurve} from "../src/examples/NectarCurve.sol";
import {NectarRouter8021, ICodeRegistry} from "../src/NectarRouter8021.sol";
import {NectarClaimer} from "../src/NectarClaimer.sol";

contract Registry is ICodeRegistry {
    mapping(string => address) public payout;
    bool public broken;

    function set(string memory code, address a) external {
        payout[code] = a;
    }

    function breakIt() external {
        broken = true;
    }

    function payoutAddress(string memory code) external view returns (address) {
        require(!broken, "down");
        return payout[code];
    }
}

contract NectarTest is Test {
    bytes32 constant M = bytes32(0);
    uint24 constant FEE = 10_000; // 1%
    uint24 constant BUY = 2_500; // 0.25%
    uint24 constant SELL = 500; // 0.05%
    uint32 constant NOTICE = 7 days;

    address creator = makeAddr("creator");
    address carrier = makeAddr("carrier");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    NectarCurve curve;

    function setUp() public {
        curve = _deploy();
        vm.deal(alice, 1000 ether);
        vm.deal(bob, 1000 ether);
    }

    function _deploy() internal returns (NectarCurve) {
        return new NectarCurve("Flower", "FLWR", creator, FEE, 1 ether, INectar.Terms(BUY, SELL, NOTICE));
    }

    function _terms(uint24 b, uint24 s, uint32 n) internal pure returns (INectar.Terms memory) {
        return INectar.Terms(b, s, n);
    }

    function _solvent(NectarCurve c) internal view {
        assertEq(address(c).balance, c.realEth() + c.creatorOwed() + c.nectarOutstanding(address(0)), "solvency");
    }

    // ------------------------------------------------------------- the read

    function test_termsReadableFromDeploy() public view {
        INectar.Terms memory t = curve.nectarTerms(M);
        assertEq(t.buyPips, BUY);
        assertEq(t.sellPips, SELL);
        assertEq(t.notice, NOTICE);
        assertEq(curve.nectarToken(M), address(0));
        (, uint64 at) = curve.nectarPending(M);
        assertEq(at, 0);
    }

    // ------------------------------------------------------- same price rule

    function testFuzz_traderPriceIgnoresCarrier(uint96 ethIn) public {
        ethIn = uint96(bound(ethIn, 1e9, 500 ether));
        NectarCurve other = _deploy();
        vm.startPrank(alice);
        uint256 withCarrier = curve.buy{value: ethIn}(alice, 0, carrier);
        uint256 without = other.buy{value: ethIn}(alice, 0, address(0));
        assertEq(withCarrier, without, "buy price differs");
        uint256 a = curve.sell(withCarrier, 0, alice, carrier);
        uint256 b = other.sell(without, 0, alice, address(0));
        vm.stopPrank();
        assertEq(a, b, "sell price differs");
        _solvent(curve);
        _solvent(other);
    }

    // --------------------------------------------------------------- payout

    function test_buyCreditsCarrierAndCreatorKeepsRest() public {
        vm.prank(alice);
        curve.buy{value: 10 ether}(alice, 0, carrier);
        assertEq(curve.nectarOwed(address(0), carrier), 0.025 ether - 1); // 0.25% of 10, less the 1 wei kept in the slot
        assertEq(curve.creatorOwed(), 0.075 ether); // 1% fee minus bounty
        _solvent(curve);
    }

    function test_noCarrierMeansCreatorKeepsWholeFee() public {
        vm.prank(alice);
        curve.buy{value: 10 ether}(alice, 0, address(0));
        assertEq(curve.creatorOwed(), 0.1 ether);
        assertEq(curve.nectarOutstanding(address(0)), 0);
    }

    function test_sellPaysTheSellRate() public {
        vm.startPrank(alice);
        uint256 tokens = curve.buy{value: 10 ether}(alice, 0, address(0));
        uint256 before = curve.realEth();
        curve.sell(tokens, 0, alice, carrier);
        vm.stopPrank();
        uint256 gross = before - curve.realEth();
        assertEq(curve.nectarOwed(address(0), carrier), gross * SELL / 1e6 - 1);
        _solvent(curve);
    }

    function test_anyoneCanClaimButOnlyCarrierIsPaid() public {
        vm.prank(alice);
        curve.buy{value: 10 ether}(alice, 0, carrier);
        vm.prank(bob);
        uint256 paid = curve.claimNectar(address(0), carrier);
        assertEq(paid, 0.025 ether - 1);
        assertEq(carrier.balance, 0.025 ether - 1);
        assertEq(curve.nectarOwed(address(0), carrier), 0);
        _solvent(curve);
        assertEq(curve.claimNectar(address(0), carrier), 0, "second claim paid");
    }

    function test_bountyCannotBePostedAboveFee() public {
        vm.prank(creator);
        vm.expectRevert(NectarCurve.BountyAboveFee.selector);
        curve.postNectar(_terms(FEE + 1, 0, NOTICE));
    }

    function test_onlyCreatorPosts() public {
        vm.prank(alice);
        vm.expectRevert(NectarCurve.NotCreator.selector);
        curve.postNectar(_terms(0, 0, 0));
    }

    // --------------------------------------------------------------- notice

    function test_raiseAppliesAtOnce() public {
        vm.prank(creator);
        curve.postNectar(_terms(5_000, SELL, NOTICE));
        assertEq(curve.nectarTerms(M).buyPips, 5_000);
        (, uint64 at) = curve.nectarPending(M);
        assertEq(at, 0);
    }

    function test_cutWaitsOutTheNotice() public {
        vm.prank(creator);
        curve.postNectar(_terms(0, 0, NOTICE));
        assertEq(curve.nectarTerms(M).buyPips, BUY, "cut applied early");
        (INectar.Terms memory next, uint64 at) = curve.nectarPending(M);
        assertEq(next.buyPips, 0);
        assertEq(at, block.timestamp + NOTICE);

        // A carrier routing one second before the deadline is still paid in full.
        vm.warp(at - 1);
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
        assertEq(curve.nectarOwed(address(0), carrier), 0.0025 ether - 1);

        vm.warp(at);
        assertEq(curve.nectarTerms(M).buyPips, 0);
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
        assertEq(curve.nectarOwed(address(0), carrier), 0.0025 ether - 1, "paid after cut");
        (, at) = curve.nectarPending(M);
        assertEq(at, 0);
    }

    function test_shorteningTheNoticeIsItselfACut() public {
        vm.startPrank(creator);
        curve.postNectar(_terms(BUY, SELL, 1));
        assertEq(curve.nectarTerms(M).notice, NOTICE);
        // Cannot use the pending short notice to rush a cut.
        curve.postNectar(_terms(0, 0, 1));
        (, uint64 at) = curve.nectarPending(M);
        vm.stopPrank();
        assertEq(at, block.timestamp + NOTICE);
        assertEq(curve.nectarTerms(M).buyPips, BUY);
    }

    function test_mixedChangeCountsAsCut() public {
        vm.prank(creator);
        curve.postNectar(_terms(BUY + 1, SELL - 1, NOTICE));
        assertEq(curve.nectarTerms(M).buyPips, BUY);
    }

    function test_raiseCancelsAPendingCut() public {
        vm.startPrank(creator);
        curve.postNectar(_terms(0, 0, NOTICE));
        curve.postNectar(_terms(BUY, SELL, NOTICE));
        vm.stopPrank();
        (, uint64 at) = curve.nectarPending(M);
        assertEq(at, 0);
        vm.warp(block.timestamp + NOTICE + 1);
        assertEq(curve.nectarTerms(M).buyPips, BUY);
    }

    function testFuzz_termsNeverFallInsideNotice(uint24 b, uint24 s, uint32 n, uint32 dt) public {
        b = uint24(bound(b, 0, FEE));
        s = uint24(bound(s, 0, FEE));
        dt = uint32(bound(dt, 0, NOTICE - 1));
        vm.prank(creator);
        curve.postNectar(_terms(b, s, n));
        vm.warp(block.timestamp + dt);
        INectar.Terms memory t = curve.nectarTerms(M);
        assertGe(t.buyPips, BUY);
        assertGe(t.sellPips, SELL);
        assertGe(t.notice, NOTICE);
    }


    // --------------------------------------------------------- launch boost

    /// A market can open with a high bounty and have it step down on its own:
    /// post the boost with a 48 hour notice, then post the standing rate in
    /// the same breath. The cut is public from the first block and lands
    /// without another transaction.
    function test_launchBoostStepsDownOnItsOwn() public {
        NectarCurve c = new NectarCurve("Boost", "BST", creator, FEE, 1 ether, INectar.Terms(5_000, 0, 48 hours));
        vm.prank(creator);
        c.postNectar(_terms(1_000, 0, 7 days));

        (INectar.Terms memory next, uint64 at) = c.nectarPending(M);
        assertEq(c.nectarTerms(M).buyPips, 5_000);
        assertEq(next.buyPips, 1_000);
        assertEq(at, block.timestamp + 48 hours);

        vm.prank(alice);
        c.buy{value: 1 ether}(alice, 0, carrier);
        assertEq(c.nectarOwed(address(0), carrier), 0.005 ether - 1);

        vm.warp(at);
        vm.prank(alice);
        c.buy{value: 1 ether}(alice, 0, carrier);
        assertEq(c.nectarOwed(address(0), carrier), 0.006 ether - 1);
        assertEq(c.nectarTerms(M).notice, 7 days);
    }

    // ------------------------------------------------- non-zero slot after claim

    function test_slotStaysNonZeroAfterClaim() public {
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
        curve.claimNectar(address(0), carrier);
        assertEq(curve.nectarOwed(address(0), carrier), 0);
        assertEq(curve.nectarOutstanding(address(0)), 1, "dust not kept");
        vm.prank(bob);
        curve.buy{value: 1 ether}(bob, 0, carrier);
        assertEq(curve.nectarOwed(address(0), carrier), 0.0025 ether);
        _solvent(curve);
    }

    function test_gas_creditCost() public {
        NectarCurve plain = _deploy();
        vm.startPrank(alice);
        plain.buy{value: 1 ether}(alice, 0, address(0));
        curve.buy{value: 1 ether}(alice, 0, address(0));
        uint256 g = gasleft();
        plain.buy{value: 1 ether}(alice, 0, address(0));
        uint256 none = g - gasleft();
        g = gasleft();
        curve.buy{value: 1 ether}(alice, 0, carrier);
        uint256 first = g - gasleft();
        curve.claimNectar(address(0), carrier);
        g = gasleft();
        curve.buy{value: 1 ether}(alice, 0, carrier);
        uint256 afterClaim = g - gasleft();
        g = gasleft();
        curve.buy{value: 1 ether}(alice, 0, carrier);
        uint256 repeat = g - gasleft();
        vm.stopPrank();
        emit log_named_uint("buy, no carrier", none);
        emit log_named_uint("buy, carrier's first ever credit", first);
        emit log_named_uint("buy, first credit after a claim", afterClaim);
        emit log_named_uint("buy, repeat credit", repeat);
        assertLt(afterClaim, first);
    }

    // ---------------------------------------------------------- batch claim

    function test_claimAcrossManyMarketsInOneCall() public {
        NectarCurve c2 = _deploy();
        NectarCurve c3 = _deploy();
        vm.startPrank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
        c2.buy{value: 2 ether}(alice, 0, carrier);
        vm.stopPrank();

        NectarClaimer claimer = new NectarClaimer();
        INectar[] memory src = new INectar[](3);
        src[0] = curve;
        src[1] = c2;
        src[2] = c3; // owes nothing; must not block the batch
        uint256 expected = 0.0025 ether + 0.005 ether - 2;
        assertEq(claimer.owedAcross(src, address(0), carrier), expected);
        vm.prank(bob);
        assertEq(claimer.claimMany(src, address(0), carrier), expected);
        assertEq(carrier.balance, expected);
        assertEq(address(claimer).balance, 0);
    }

    function test_bestEffortClaimSkipsAFailingSourceAndSaysSo() public {
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
        NectarClaimer claimer = new NectarClaimer();
        INectar[] memory src = new INectar[](2);
        src[0] = INectar(address(new Registry())); // not a Nectar contract: its claim reverts
        src[1] = curve;

        vm.expectRevert();
        claimer.claimMany(src, address(0), carrier);

        (uint256[] memory amounts, bool[] memory ok) = claimer.claimManyBestEffort(src, address(0), carrier);
        assertFalse(ok[0]);
        assertTrue(ok[1]);
        assertEq(amounts[0], 0);
        assertEq(amounts[1], 0.0025 ether - 1);
        assertEq(carrier.balance, 0.0025 ether - 1);
    }

    function test_curveRefusesFeeAboveOneHundredPercent() public {
        vm.expectRevert(NectarCurve.FeeOutOfRange.selector);
        new NectarCurve("X", "X", creator, 1_000_001, 1 ether, INectar.Terms(0, 0, 0));
    }

    // --------------------------------------------------------- curve sanity

    function testFuzz_roundTripNeverProfits(uint96 ethIn, bool carried) public {
        ethIn = uint96(bound(ethIn, 1e9, 500 ether));
        address c = carried ? alice : address(0); // self-carry: the worst case
        uint256 start = alice.balance;
        vm.startPrank(alice);
        uint256 tokens = curve.buy{value: ethIn}(alice, 0, c);
        curve.sell(tokens, 0, alice, c);
        if (curve.nectarOwed(address(0), alice) > 0) curve.claimNectar(address(0), alice);
        vm.stopPrank();
        assertLe(alice.balance, start, "free money");
        _solvent(curve);
    }

    // --------------------------------------------------------------- router

    function _suffix(string memory codes) internal pure returns (bytes memory) {
        return abi.encodePacked(codes, uint8(bytes(codes).length), uint8(0), bytes16(0x80218021802180218021802180218021));
    }

    function test_suffixMatchesOxVectors() public {
        Registry reg = new Registry();
        reg.set("baseapp", carrier);
        NectarRouter8021 r = new NectarRouter8021(reg);
        // vectors from the ox/erc8021 docs
        assertEq(r.carrierOf(hex"dddddddd62617365617070070080218021802180218021802180218021"), carrier);
        assertEq(r.carrierOf(hex"626173656170702c6d6f7270686f0e0080218021802180218021802180218021"), carrier);
        assertEq(r.carrierOf(hex"dddddddd"), address(0));
        assertEq(r.carrierOf(hex""), address(0));
    }

    function test_builderCodeEarnsThroughRouter() public {
        Registry reg = new Registry();
        reg.set("baseapp", carrier);
        NectarRouter8021 r = new NectarRouter8021(reg);

        bytes memory call_ = abi.encodeCall(r.buy, (curve, 0));
        vm.prank(alice);
        (bool ok,) = address(r).call{value: 10 ether}(bytes.concat(call_, _suffix("baseapp")));
        assertTrue(ok);
        assertEq(curve.nectarOwed(address(0), carrier), 0.025 ether - 1);
        assertGt(curve.balanceOf(alice), 0);

        uint256 bal = curve.balanceOf(alice);
        vm.startPrank(alice);
        curve.approve(address(r), bal);
        (ok,) = address(r).call(bytes.concat(abi.encodeCall(r.sell, (curve, bal, 0)), _suffix("baseapp,wallet")));
        vm.stopPrank();
        assertTrue(ok);
        assertGt(curve.nectarOwed(address(0), carrier), 0.025 ether);
        _solvent(curve);
    }

    function test_routerTradesWithoutSuffixOrWithBadRegistry() public {
        Registry reg = new Registry();
        NectarRouter8021 r = new NectarRouter8021(reg);
        vm.prank(alice);
        r.buy{value: 1 ether}(curve, 0);
        assertEq(curve.nectarOutstanding(address(0)), 0);

        reg.breakIt();
        vm.prank(alice);
        (bool ok,) = address(r).call{value: 1 ether}(bytes.concat(abi.encodeCall(r.buy, (curve, 0)), _suffix("x")));
        assertTrue(ok, "registry outage blocked a trade");
        assertEq(curve.nectarOutstanding(address(0)), 0);
    }

    // ------------------------------------------------------------------ gas

    function test_gas_buyNoCarrier() public {
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, address(0));
    }

    function test_gas_buyFirstTimeCarrier() public {
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
    }

    function test_gas_buyRepeatCarrier() public {
        vm.prank(alice);
        curve.buy{value: 1 ether}(alice, 0, carrier);
        vm.prank(bob);
        uint256 g = gasleft();
        curve.buy{value: 1 ether}(bob, 0, carrier);
        emit log_named_uint("gas, repeat carrier buy", g - gasleft());
    }
}
