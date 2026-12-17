// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AttestedCodeRegistry} from "../src/examples/AttestedCodeRegistry.sol";
import {NectarRouter8021} from "../src/NectarRouter8021.sol";

contract AttestedCodeRegistryTest is Test {
    AttestedCodeRegistry reg;
    uint256 attesterKey = 0xA77E57;
    address attester;
    address admin = makeAddr("admin");
    address holder = makeAddr("holder");
    address payout = makeAddr("payout");
    address squatter = makeAddr("squatter");

    function setUp() public {
        attester = vm.addr(attesterKey);
        reg = new AttestedCodeRegistry(admin, attester);
    }

    function _sign(uint256 key, string memory code, address h, address p, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, reg.claimDigest(code, h, p, deadline));
        return abi.encodePacked(r, s, v);
    }

    function _register(string memory code) internal {
        uint256 deadline = block.timestamp + 1 days;
        reg.register(code, holder, payout, deadline, _sign(attesterKey, code, holder, payout, deadline));
    }

    function test_attestedCodeRegisters() public {
        _register("baseapp");
        assertEq(reg.payoutAddress("baseapp"), payout);
        assertEq(reg.holderOf("baseapp"), holder);
    }

    function test_squatterCannotClaimWithoutAttestation() public {
        uint256 deadline = block.timestamp + 1 days;
        bytes memory forged = _sign(0xBAD, "baseapp", squatter, squatter, deadline);
        vm.prank(squatter);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", squatter, squatter, deadline, forged);
    }

    function test_attestationCannotBeBentToAnotherPayoutOrCode() public {
        uint256 deadline = block.timestamp + 1 days;
        bytes memory sig = _sign(attesterKey, "baseapp", holder, payout, deadline);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", holder, squatter, deadline, sig);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", squatter, payout, deadline, sig);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("wallet", holder, payout, deadline, sig);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", holder, payout, deadline + 1, sig);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", holder, payout, deadline, hex"1234");
    }

    function test_expiredAttestationAndTakenCodeRefused() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(attesterKey, "baseapp", holder, payout, deadline);
        vm.warp(deadline + 1);
        vm.expectRevert(AttestedCodeRegistry.Expired.selector);
        reg.register("baseapp", holder, payout, deadline, sig);

        _register("baseapp");
        uint256 later = block.timestamp + 1 days;
        bytes memory again = _sign(attesterKey, "baseapp", squatter, squatter, later);
        vm.expectRevert(AttestedCodeRegistry.Taken.selector);
        reg.register("baseapp", squatter, squatter, later, again);
    }

    function test_badCodesRefused() public {
        string[4] memory bad = ["", "has,comma", "has space", "a-code-that-is-longer-than-32-bytes"];
        for (uint256 i; i < bad.length; ++i) {
            uint256 deadline = block.timestamp + 1 days;
            bytes memory sig = _sign(attesterKey, bad[i], holder, payout, deadline);
            vm.expectRevert(AttestedCodeRegistry.BadCode.selector);
            reg.register(bad[i], holder, payout, deadline, sig);
        }
    }

    function test_onlyHolderChangesPayoutAndHandsOver() public {
        _register("baseapp");
        vm.prank(squatter);
        vm.expectRevert(AttestedCodeRegistry.NotHolder.selector);
        reg.setPayout("baseapp", squatter);

        address next = makeAddr("next");
        vm.prank(holder);
        reg.setPayout("baseapp", next);
        assertEq(reg.payoutAddress("baseapp"), next);

        vm.prank(holder);
        reg.offerCode("baseapp", squatter);
        vm.prank(holder);
        reg.offerCode("baseapp", address(0)); // withdrawn
        vm.prank(squatter);
        vm.expectRevert(AttestedCodeRegistry.NotOffered.selector);
        reg.acceptCode("baseapp");

        vm.prank(holder);
        reg.offerCode("baseapp", next);
        vm.prank(next);
        reg.acceptCode("baseapp");
        assertEq(reg.holderOf("baseapp"), next);
        vm.prank(holder);
        vm.expectRevert(AttestedCodeRegistry.NotHolder.selector);
        reg.setPayout("baseapp", holder);
    }

    function test_revokeClearsAndOldAttestationsDie() public {
        uint256 deadline = block.timestamp + 1 days;
        bytes memory sig = _sign(attesterKey, "baseapp", holder, payout, deadline);
        reg.register("baseapp", holder, payout, deadline, sig);

        vm.expectRevert(AttestedCodeRegistry.NotAdmin.selector);
        reg.revoke("baseapp");
        vm.prank(admin);
        reg.revoke("baseapp");
        assertEq(reg.payoutAddress("baseapp"), address(0));

        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", holder, payout, deadline, sig);
        _register("baseapp"); // a fresh attestation works
        assertEq(reg.holderOf("baseapp"), holder);
    }

    function test_adminRotatesAttesterAndHandsOver() public {
        uint256 newKey = 0xC0FFEE;
        vm.prank(admin);
        reg.setAttester(vm.addr(newKey));
        uint256 deadline = block.timestamp + 1 days;
        bytes memory oldSig = _sign(attesterKey, "baseapp", holder, payout, deadline);
        vm.expectRevert(AttestedCodeRegistry.BadAttestation.selector);
        reg.register("baseapp", holder, payout, deadline, oldSig);
        reg.register("baseapp", holder, payout, deadline, _sign(newKey, "baseapp", holder, payout, deadline));

        address next = makeAddr("nextAdmin");
        vm.prank(admin);
        reg.offerAdmin(next);
        vm.prank(squatter);
        vm.expectRevert(AttestedCodeRegistry.NotOffered.selector);
        reg.acceptAdmin();
        vm.prank(next);
        reg.acceptAdmin();
        assertEq(reg.admin(), next);
    }

    function test_routerPaysTheAttestedPayout() public {
        _register("baseapp");
        NectarRouter8021 r = new NectarRouter8021(reg);
        bytes memory suffix =
            abi.encodePacked("baseapp", uint8(7), uint8(0), bytes16(0x80218021802180218021802180218021));
        assertEq(r.carrierOf(bytes.concat(hex"deadbeef", suffix)), payout);
    }
}
