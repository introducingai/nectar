// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {INectar} from "./INectar.sol";

/// @title NectarClaimer: collect from many Nectar contracts in one transaction
/// @notice Claims are open to anyone and always pay the carrier, so batching
///         them needs no permissions and holds no funds.
contract NectarClaimer {
    function claimMany(INectar[] calldata sources, address token, address carrier)
        external
        returns (uint256 total)
    {
        for (uint256 i; i < sources.length; ++i) {
            total += sources[i].claimNectar(token, carrier);
        }
    }

    function owedAcross(INectar[] calldata sources, address token, address carrier)
        external
        view
        returns (uint256 total)
    {
        for (uint256 i; i < sources.length; ++i) {
            total += sources[i].nectarOwed(token, carrier);
        }
    }
}
