// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ICodeRegistry} from "../NectarRouter8021.sol";

/// @notice First-come code registry for testnets that have no ERC-8021
///         registry of their own. Not for production.
contract SimpleCodeRegistry is ICodeRegistry {
    mapping(string => address) private _payout;

    event Registered(string code, address payout);

    error Taken();

    function register(string calldata code, address payout) external {
        if (_payout[code] != address(0)) revert Taken();
        _payout[code] = payout;
        emit Registered(code, payout);
    }

    function payoutAddress(string memory code) external view returns (address) {
        return _payout[code];
    }
}
