// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {Script,console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {NectarGuardedSell} from "../src/v4/NectarGuardedSell.sol";
contract DeployGuardedSell is Script {
 function run() external {
  require(block.chainid==46630,"Robinhood testnet only");
  PoolKey memory key=PoolKey(Currency.wrap(address(0)),Currency.wrap(0x4a71693f45b6A206389e0E847002f4eCFAc6cCC5),3000,60,IHooks(0x3dB4388C5eFc84fd2Ab3d9C570F168966a7bd0CC));
  vm.startBroadcast(vm.envAddress("OWNER"));
  NectarGuardedSell adapter=new NectarGuardedSell(IPoolManager(0xdeC0730E21FD0A15b723e1d404271F0C520fE4a9),key);
  vm.stopBroadcast();console2.log("NectarGuardedSell",address(adapter));
 }
}
