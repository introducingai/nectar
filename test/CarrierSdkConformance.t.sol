// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {Test} from "forge-std/Test.sol";
import {INectar} from "../src/INectar.sol";
import {NectarRouter8021} from "../src/NectarRouter8021.sol";
import {NectarHook} from "../src/v4/NectarHook.sol";
contract CarrierSdkConformanceTest is Test {
    function test_sdkSelectorsMatchSolidity() public pure {
        assertEq(INectar.nectarToken.selector, bytes4(0xf2e3655b));
        assertEq(INectar.nectarTerms.selector, bytes4(0xd125105a));
        assertEq(INectar.nectarPending.selector, bytes4(0xef1f600f));
        assertEq(INectar.nectarOwed.selector, bytes4(0x86e59fa6));
        assertEq(INectar.claimNectar.selector, bytes4(0xe52e8981));
        assertEq(NectarRouter8021.buy.selector, bytes4(0xcce7ec13));
        assertEq(NectarRouter8021.sell.selector, bytes4(0x6a272462));
        assertEq(NectarHook.feesOf.selector, bytes4(0x7b284c1d));
    }
    function test_paidTopicMatchesSdk() public pure {
        assertEq(keccak256("NectarPaid(bytes32,address,address,address,bool,uint256,uint256)"),
            bytes32(0xefe940c65baf9aa0a8a1a90f9909b4ea40ac38b48a2d9f1ff00be7f515d85d65));
    }
}
