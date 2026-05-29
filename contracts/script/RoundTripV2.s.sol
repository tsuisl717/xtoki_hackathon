// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {Toki} from "../src/Toki.sol";

/// @notice 真‧mainnet round-trip 證明：mint 0.01 OKB → 即時 sell 全部 → 對返 OKB。
contract RoundTripV2 is Script {
    Toki constant TOKI = Toki(payable(0xf54C9BFC1F95Eafa8Fe9E71d30de0391BCF6220a));

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address me = vm.addr(pk);
        uint256 amt = 0.01 ether;

        uint256 okbStart = me.balance;
        console2.log("== before ==");
        console2.log("OKB :", okbStart);

        vm.startBroadcast(pk);
        uint256 minted = TOKI.mint{value: amt}();
        console2.log("minted xToki:", minted);
        uint256 received = TOKI.sell(minted, 0);
        vm.stopBroadcast();

        console2.log("== after ==");
        console2.log("OKB received from sell:", received);
        console2.log("OKB balance now:", me.balance);
        console2.log("net delta (incl gas):", int256(me.balance) - int256(okbStart));
    }
}
