// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {INectar} from "../INectar.sol";
import {NectarBase} from "../NectarBase.sol";

/// @title NectarCurve: a minimal bonding curve that posts Nectar terms
/// @notice Test fixture for the standard, not a production launchpad. A fixed
///         supply sits on a constant-product curve with a virtual ETH reserve.
///         One fee is charged on every trade; the carrier's bounty comes out
///         of that fee and the creator keeps the rest.
contract NectarCurve is NectarBase {
    string public name;
    string public symbol;
    uint8 public constant decimals = 18;
    uint256 public constant totalSupply = 1_000_000_000e18;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public immutable creator;
    /// Fee on every trade, in pips of the ETH notional.
    uint24 public immutable feePips;
    uint256 public immutable virtualEth;

    /// ETH actually held for the curve (excludes the virtual reserve and fees).
    uint256 public realEth;
    /// Tokens still on the curve.
    uint256 public tokenReserve;
    uint256 public creatorOwed;

    uint256 private _lock = 1;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Trade(address indexed trader, bool buy, uint256 ethNotional, uint256 tokens, uint256 fee);

    error NotCreator();
    error Slippage();
    error BountyAboveFee();
    error Reentered();
    error SendFailed();
    error ZeroTrade();
    error FeeOutOfRange();

    modifier lock() {
        if (_lock != 1) revert Reentered();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        address creator_,
        uint24 feePips_,
        uint256 virtualEth_,
        Terms memory terms
    ) {
        if (feePips_ > PIPS) revert FeeOutOfRange();
        name = name_;
        symbol = symbol_;
        creator = creator_;
        feePips = feePips_;
        virtualEth = virtualEth_;
        tokenReserve = totalSupply;
        balanceOf[address(this)] = totalSupply;
        emit Transfer(address(0), address(this), totalSupply);
        _checkTerms(terms);
        _postNectar(bytes32(0), terms);
    }

    // ----------------------------------------------------------------- nectar

    /// This contract is one market, named bytes32(0), paid in the native coin.
    function nectarToken(bytes32) external pure returns (address) {
        return address(0);
    }

    /// @notice Creator posts new terms. Raises apply now; cuts wait out the notice.
    function postNectar(Terms calldata terms) external {
        if (msg.sender != creator) revert NotCreator();
        _checkTerms(terms);
        _postNectar(bytes32(0), terms);
    }

    function _checkTerms(Terms memory t) private view {
        if (t.buyPips > feePips || t.sellPips > feePips) revert BountyAboveFee();
    }

    function _sendNectar(address, address to, uint256 amount) internal override {
        _send(to, amount);
    }

    // ------------------------------------------------------------------ trade

    /// @param to      Receives the tokens.
    /// @param minOut  Minimum tokens out.
    /// @param carrier Who routed this trade; address(0) for none.
    function buy(address to, uint256 minOut, address carrier) external payable lock returns (uint256 out) {
        uint256 fee = msg.value * feePips / PIPS;
        uint256 net = msg.value - fee;
        uint256 eth = virtualEth + realEth;
        out = tokenReserve * net / (eth + net);
        if (out == 0) revert ZeroTrade();
        if (out < minOut) revert Slippage();

        realEth += net;
        tokenReserve -= out;
        creatorOwed += fee - _creditNectar(bytes32(0), address(0), carrier, to, true, msg.value, fee);

        _move(address(this), to, out);
        emit Trade(to, true, msg.value, out, fee);
    }

    /// @param amountIn Tokens sold, taken from msg.sender.
    /// @param minOut   Minimum ETH out, after the fee.
    /// @param to       Receives the ETH.
    /// @param carrier  Who routed this trade; address(0) for none.
    function sell(uint256 amountIn, uint256 minOut, address to, address carrier)
        external
        lock
        returns (uint256 out)
    {
        uint256 eth = virtualEth + realEth;
        uint256 gross = eth * amountIn / (tokenReserve + amountIn);
        if (gross == 0) revert ZeroTrade();
        uint256 fee = gross * feePips / PIPS;
        out = gross - fee;
        if (out < minOut) revert Slippage();

        _move(msg.sender, address(this), amountIn);
        realEth -= gross;
        tokenReserve += amountIn;
        creatorOwed += fee - _creditNectar(bytes32(0), address(0), carrier, msg.sender, false, gross, fee);

        emit Trade(msg.sender, false, gross, amountIn, fee);
        _send(to, out);
    }

    function claimCreator() external lock returns (uint256 amount) {
        amount = creatorOwed;
        creatorOwed = 0;
        _send(creator, amount);
    }

    // ------------------------------------------------------------------ token

    function transfer(address to, uint256 value) external returns (bool) {
        _move(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 a = allowance[from][msg.sender];
        if (a != type(uint256).max) allowance[from][msg.sender] = a - value;
        _move(from, to, value);
        return true;
    }

    function _move(address from, address to, uint256 value) private {
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert SendFailed();
    }
}
