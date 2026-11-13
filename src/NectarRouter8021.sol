// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Suffix8021} from "./lib/Suffix8021.sol";
import {NectarCurve} from "./examples/NectarCurve.sol";

/// ERC-8021 code registry: maps an attribution code to where it is paid.
interface ICodeRegistry {
    function payoutAddress(string memory code) external view returns (address);
}

/// @title NectarRouter8021: lets ERC-8021 builder codes earn Nectar
/// @notice A frontend that already appends an ERC-8021 suffix to its
///         transactions needs no other change: this router reads the first
///         code from the calldata tail, looks up its payout address and names
///         it as the carrier. No suffix, an unknown code or a failing registry
///         all mean "no carrier"; the trade still goes through.
contract NectarRouter8021 {
    ICodeRegistry public immutable registry;

    constructor(ICodeRegistry registry_) {
        registry = registry_;
    }

    function buy(NectarCurve market, uint256 minOut) external payable returns (uint256) {
        return market.buy{value: msg.value}(msg.sender, minOut, carrierOf(msg.data));
    }

    function sell(NectarCurve market, uint256 amountIn, uint256 minOut) external returns (uint256) {
        market.transferFrom(msg.sender, address(this), amountIn);
        return market.sell(amountIn, minOut, msg.sender, carrierOf(msg.data));
    }

    /// @notice The carrier a piece of calldata names, or address(0).
    function carrierOf(bytes calldata data) public view returns (address) {
        string memory code = Suffix8021.firstCode(data);
        if (bytes(code).length == 0) return address(0);
        try registry.payoutAddress(code) returns (address a) {
            return a;
        } catch {
            return address(0);
        }
    }
}
