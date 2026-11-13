// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {INectar} from "./INectar.sol";

/// @title NectarClaimer: collect from many Nectar contracts in one transaction
/// @notice Claims are open to anyone and always pay the carrier, so batching
///         them needs no permissions and holds no funds.
contract NectarClaimer {
    /// @notice All or nothing: one failing source reverts the whole batch.
    function claimMany(INectar[] calldata sources, address token, address carrier)
        external
        returns (uint256 total)
    {
        for (uint256 i; i < sources.length; ++i) {
            total += sources[i].claimNectar(token, carrier);
        }
    }

    /// @notice Like `claimMany`, but a source that reverts does not block the
    ///         rest. Failures are reported, never hidden: check `ok`.
    /// @return amounts What each source paid; 0 where it failed or owed nothing.
    /// @return ok      False for each source whose claim reverted.
    function claimManyBestEffort(INectar[] calldata sources, address token, address carrier)
        external
        returns (uint256[] memory amounts, bool[] memory ok)
    {
        amounts = new uint256[](sources.length);
        ok = new bool[](sources.length);
        for (uint256 i; i < sources.length; ++i) {
            try sources[i].claimNectar(token, carrier) returns (uint256 a) {
                amounts[i] = a;
                ok[i] = true;
            } catch {}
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
