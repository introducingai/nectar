// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {INectar} from "../src/INectar.sol";
import {NectarCurve} from "../src/examples/NectarCurve.sol";

contract Handler is Test {
    NectarCurve public curve;
    address[4] public actors;
    address[3] public carriers;
    uint256 public floorBuy;
    uint256 public floorSell;

    constructor(NectarCurve c) {
        curve = c;
        for (uint256 i; i < 4; ++i) {
            actors[i] = makeAddr(string(abi.encodePacked("actor", i)));
            vm.deal(actors[i], 1e6 ether);
        }
        carriers[0] = address(0);
        carriers[1] = makeAddr("c1");
        carriers[2] = makeAddr("c2");
    }

    function buy(uint256 a, uint256 c, uint96 amt) external {
        amt = uint96(bound(amt, 1e9, 100 ether));
        vm.prank(actors[a % 4]);
        curve.buy{value: amt}(actors[a % 4], 0, carriers[c % 3]);
    }

    function sell(uint256 a, uint256 c, uint256 frac) external {
        address who = actors[a % 4];
        uint256 amt = curve.balanceOf(who) * bound(frac, 1, 100) / 100;
        if (amt == 0) return;
        vm.prank(who);
        curve.sell(amt, 0, who, carriers[c % 3]);
    }

    function claim(uint256 c) external {
        address who = carriers[1 + c % 2];
        if (curve.nectarOwed(address(0), who) == 0) return;
        curve.claimNectar(address(0), who);
    }

    function claimCreator() external {
        curve.claimCreator();
    }

    function post(uint24 b, uint24 s, uint32 n) external {
        b = uint24(bound(b, 0, curve.feePips()));
        s = uint24(bound(s, 0, curve.feePips()));
        n = uint32(bound(n, 0, 30 days));
        vm.prank(curve.creator());
        curve.postNectar(INectar.Terms(b, s, n));
    }

    function warp(uint32 dt) external {
        vm.warp(block.timestamp + bound(dt, 1, 10 days));
    }
}

contract NectarInvariantTest is Test {
    NectarCurve curve;
    Handler h;

    function setUp() public {
        curve = new NectarCurve("Flower", "FLWR", makeAddr("creator"), 10_000, 1 ether, INectar.Terms(2_500, 500, 7 days));
        h = new Handler(curve);
        targetContract(address(h));
    }

    /// Every wei in the contract is accounted for: curve reserve, creator fees, carrier bounties.
    function invariant_solvent() public view {
        assertEq(address(curve).balance, curve.realEth() + curve.creatorOwed() + curve.nectarOutstanding(address(0)));
    }

    /// What carriers are owed in total equals the sum of what each is owed, plus kept dust.
    function invariant_owedSumsUp() public view {
        uint256 sum = curve.nectarOwed(address(0), h.carriers(1)) + curve.nectarOwed(address(0), h.carriers(2));
        uint256 out = curve.nectarOutstanding(address(0));
        // each carrier slot may hold 1 wei that the view does not report
        assertGe(out, sum);
        assertLe(out - sum, 2);
    }

    /// Tokens are conserved.
    function invariant_supply() public view {
        uint256 sum = curve.balanceOf(address(curve));
        for (uint256 i; i < 4; ++i) sum += curve.balanceOf(h.actors(i));
        assertEq(sum, curve.totalSupply());
        assertEq(curve.balanceOf(address(curve)), curve.tokenReserve());
    }
}
