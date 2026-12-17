// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ICodeRegistry} from "../NectarRouter8021.sol";

/// @title AttestedCodeRegistry: builder codes that only their owner can claim
/// @notice A code is registered only with a signature from the registry's
///         attester, naming the code, its holder and its payout address. The
///         attester checks off-chain that the holder really runs the frontend
///         behind the code (for example a DNS record, a signed message from a
///         known deployer, or an entry in an upstream ERC-8021 registry) and
///         then signs. This closes the squatting that a first-come registry
///         allows, where anyone can claim a well-known code first and collect
///         its bounties.
///
///         After registration the holder alone changes the payout, and hands
///         the code on in two steps. The admin can rotate the attester and
///         revoke a code (for a mistaken or disputed attestation); a revoked
///         code needs a fresh attestation, and older signatures for it stop
///         working.
///
/// @dev    Trust: the attester decides who gets a code, and the admin can
///         revoke one. Both should be a multisig or a timelocked contract on
///         mainnet. Neither can move a payout to an address the holder did
///         not choose: a revoke only clears the code.
contract AttestedCodeRegistry is ICodeRegistry, EIP712 {
    bytes32 public constant CLAIM_TYPEHASH =
        keccak256("Claim(string code,address holder,address payout,uint256 nonce,uint256 deadline)");
    /// Longest code accepted, in bytes.
    uint256 public constant MAX_CODE_LENGTH = 32;

    struct Entry {
        address holder;
        address payout;
    }

    address public admin;
    address public pendingAdmin;
    address public attester;

    mapping(bytes32 codeHash => Entry) private _entries;
    mapping(bytes32 codeHash => address) public pendingHolder;
    /// Bumped on every revoke so earlier attestations for the code expire.
    mapping(bytes32 codeHash => uint256) public nonces;

    event Registered(string code, address indexed holder, address payout);
    event PayoutChanged(string code, address payout);
    event CodeOffered(string code, address indexed to);
    event HolderChanged(string code, address indexed holder);
    event Revoked(string code);
    event AttesterChanged(address attester);
    event AdminOffered(address to);
    event AdminChanged(address admin);

    error Taken();
    error BadCode();
    error NoPayout();
    error Expired();
    error BadAttestation();
    error NotHolder();
    error NotOffered();
    error NotAdmin();
    error NoAttester();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor(address admin_, address attester_) EIP712("Nectar AttestedCodeRegistry", "1") {
        if (admin_ == address(0) || attester_ == address(0)) revert NoAttester();
        admin = admin_;
        attester = attester_;
        emit AdminChanged(admin_);
        emit AttesterChanged(attester_);
    }

    // ----------------------------------------------------------------- reads

    function payoutAddress(string memory code) external view returns (address) {
        return _entries[keccak256(bytes(code))].payout;
    }

    function holderOf(string calldata code) external view returns (address) {
        return _entries[keccak256(bytes(code))].holder;
    }

    /// The digest the attester signs for a claim.
    function claimDigest(string calldata code, address holder, address payout, uint256 deadline)
        public
        view
        returns (bytes32)
    {
        bytes32 h = keccak256(bytes(code));
        return _hashTypedDataV4(keccak256(abi.encode(CLAIM_TYPEHASH, h, holder, payout, nonces[h], deadline)));
    }

    // ---------------------------------------------------------------- holder

    /// @notice Register a code with the attester's signature. Anyone may submit
    ///         it; the code goes to the holder the attester named.
    function register(
        string calldata code,
        address holder,
        address payout,
        uint256 deadline,
        bytes calldata signature
    ) external {
        _checkCode(code);
        if (holder == address(0) || payout == address(0)) revert NoPayout();
        if (block.timestamp > deadline) revert Expired();
        bytes32 h = keccak256(bytes(code));
        if (_entries[h].holder != address(0)) revert Taken();
        (address signer, ECDSA.RecoverError err,) =
            ECDSA.tryRecover(claimDigest(code, holder, payout, deadline), signature);
        if (err != ECDSA.RecoverError.NoError || signer != attester) revert BadAttestation();
        _entries[h] = Entry(holder, payout);
        emit Registered(code, holder, payout);
    }

    function setPayout(string calldata code, address payout) external {
        Entry storage e = _held(code);
        if (payout == address(0)) revert NoPayout();
        e.payout = payout;
        emit PayoutChanged(code, payout);
    }

    /// @notice Step 1 of a handover. Offering address(0) withdraws an offer.
    function offerCode(string calldata code, address to) external {
        _held(code);
        pendingHolder[keccak256(bytes(code))] = to;
        emit CodeOffered(code, to);
    }

    /// @notice Step 2: the named address accepts. The payout stays as it was
    ///         until the new holder changes it.
    function acceptCode(string calldata code) external {
        bytes32 h = keccak256(bytes(code));
        if (msg.sender != pendingHolder[h] || msg.sender == address(0)) revert NotOffered();
        _entries[h].holder = msg.sender;
        pendingHolder[h] = address(0);
        emit HolderChanged(code, msg.sender);
    }

    // ----------------------------------------------------------------- admin

    /// @notice Clear a code registered by mistake or in dispute. It can be
    ///         registered again only with a fresh attestation.
    function revoke(string calldata code) external onlyAdmin {
        bytes32 h = keccak256(bytes(code));
        delete _entries[h];
        pendingHolder[h] = address(0);
        ++nonces[h];
        emit Revoked(code);
    }

    function setAttester(address attester_) external onlyAdmin {
        if (attester_ == address(0)) revert NoAttester();
        attester = attester_;
        emit AttesterChanged(attester_);
    }

    function offerAdmin(address to) external onlyAdmin {
        pendingAdmin = to;
        emit AdminOffered(to);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin || msg.sender == address(0)) revert NotOffered();
        admin = msg.sender;
        pendingAdmin = address(0);
        emit AdminChanged(msg.sender);
    }

    // -------------------------------------------------------------- internal

    function _held(string calldata code) private view returns (Entry storage e) {
        e = _entries[keccak256(bytes(code))];
        if (msg.sender != e.holder || msg.sender == address(0)) revert NotHolder();
    }

    /// Printable ASCII with no comma: the router reads the code up to the
    /// first comma, so a code containing one could never be looked up.
    function _checkCode(string calldata code) private pure {
        bytes calldata b = bytes(code);
        if (b.length == 0 || b.length > MAX_CODE_LENGTH) revert BadCode();
        for (uint256 i; i < b.length; ++i) {
            bytes1 c = b[i];
            if (c < 0x21 || c > 0x7e || c == 0x2c) revert BadCode();
        }
    }
}
