// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Reads an ERC-8021 schema 0 attribution suffix from calldata.
/// @dev Layout, read from the end (matches the `ox/erc8021` encoder):
///      codes (ASCII, comma separated) | codesLength (1) | schemaId (1) | marker (16)
library Suffix8021 {
    bytes16 internal constant MARKER = 0x80218021802180218021802180218021;

    /// @return code The first attribution code, or empty when `data` carries
    ///         no schema 0 suffix.
    function firstCode(bytes calldata data) internal pure returns (string memory code) {
        uint256 n = data.length;
        if (n < 18) return "";
        if (bytes16(data[n - 16:]) != MARKER) return "";
        if (uint8(data[n - 17]) != 0) return "";
        uint256 len = uint8(data[n - 18]);
        if (len == 0 || n < 18 + len) return "";
        bytes calldata codes = data[n - 18 - len:n - 18];
        uint256 end = len;
        for (uint256 i; i < len; ++i) {
            if (codes[i] == 0x2c) {
                end = i;
                break;
            }
        }
        return string(codes[:end]);
    }
}
