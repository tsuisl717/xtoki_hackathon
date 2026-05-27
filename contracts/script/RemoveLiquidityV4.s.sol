// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

import {Toki} from "../src/Toki.sol";

/// @notice 撤走舊池嘅全部 LP（重部署前，免 ~0.07 OKB stranded）。
///   讀返 position liquidity（owner = LP router）→ modifyLiquidity 負 delta 撤走 → token 退返 caller。
///   先 simulate（唔加 --broadcast）；caller = 舊 deployer 0x1C2f（PRIVATE_KEY）。
contract RemoveLiquidityV4 is Script {
    using StateLibrary for IPoolManager;

    IPoolManager constant PM = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);
    Toki constant TOKI = Toki(0xBeE513F1ad3f184BD5d6070C85D1000B5A4aef34);
    PoolModifyLiquidityTest constant LP_ROUTER =
        PoolModifyLiquidityTest(0x564AA9e481fC722e0D81b1821E1f89f718cC70b0);
    IHooks constant HOOK = IHooks(0xdCf1de251F7a882260Ee4dC7002d82DC50CcC044);
    int24 constant TL = 100140;
    int24 constant TU = 101340;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address me = vm.addr(pk);

        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(address(TOKI)),
            fee: 3000,
            tickSpacing: 60,
            hooks: HOOK
        });
        PoolId id = key.toId();

        // position owner = LP router（佢先係喺 PoolManager 落單嗰個）
        (uint128 liq,,) = PM.getPositionInfo(id, address(LP_ROUTER), TL, TU, bytes32(0));
        require(liq > 0, "no liquidity");

        console2.log("== RemoveLiquidityV4 (pre) ==");
        console2.log("position liq :", uint256(liq));
        console2.log("my OKB  (pre):", me.balance);
        console2.log("my xToki(pre):", TOKI.balanceOf(me));

        vm.startBroadcast(pk);
        LP_ROUTER.modifyLiquidity(
            key,
            ModifyLiquidityParams({tickLower: TL, tickUpper: TU, liquidityDelta: -int256(uint256(liq)), salt: bytes32(0)}),
            "",
            false,
            false
        );
        vm.stopBroadcast();

        console2.log("== RemoveLiquidityV4 (post) ==");
        console2.log("my OKB  (post):", me.balance);
        console2.log("my xToki(post):", TOKI.balanceOf(me));
    }
}
