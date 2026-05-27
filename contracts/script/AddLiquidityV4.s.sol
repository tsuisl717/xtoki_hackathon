// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {LiquidityAmounts} from "@uniswap/v4-periphery/src/libraries/LiquidityAmounts.sol";

import {Toki} from "../src/Toki.sol";

/// @notice 補加真實流動性去已部署嘅 X Layer mainnet v4 池（修正 DeployV4 嗰次 dust LP）。
///   讀現價 → 用 LiquidityAmounts 由實際 token 數量計返正確 liquidityDelta → modifyLiquidity。
///   先 simulate（唔加 --broadcast）睇 amounts，啱先 broadcast。
contract AddLiquidityV4 is Script {
    using StateLibrary for IPoolManager;

    IPoolManager constant PM = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);
    Toki constant TOKI = Toki(0xfA95db5C36C834F2580EDe11e9925A2505C7ACA0);
    PoolModifyLiquidityTest constant LP_ROUTER =
        PoolModifyLiquidityTest(0x4d741960909EaEF6ad81913b347e04E87b82ddc4);
    IHooks constant HOOK = IHooks(0xAa8041a895F4cc304F5A4351765d5F714cDbC044);

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address me = vm.addr(pk);

        // 想投入嘅上限：xToki side 用 seed mint 出嚟嘅貨、OKB side 用錢包餘額
        uint256 addXToki = vm.envOr("ADD_XTOKI", uint256(1770 ether));
        uint256 addOkb = vm.envOr("ADD_OKB", uint256(0.08 ether));

        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(address(TOKI)),
            fee: 3000,
            tickSpacing: 60,
            hooks: HOOK
        });

        // 讀現價（無 swap 過所以仍係 init 價，但讀 live 最穩陣）
        (uint160 sqrtP,,,) = PM.getSlot0(key.toId());
        int24 cur = TickMath.getTickAtSqrtPrice(sqrtP);
        int24 tl = (cur / 60) * 60 - 600;
        int24 tu = (cur / 60) * 60 + 600;
        uint160 sqrtL = TickMath.getSqrtPriceAtTick(tl);
        uint160 sqrtU = TickMath.getSqrtPriceAtTick(tu);

        // 由實際數量計 liquidityDelta（取 token0/token1 兩邊嘅 min）
        // amount0 = OKB(currency0)、amount1 = xToki(currency1)
        uint128 liq = LiquidityAmounts.getLiquidityForAmounts(sqrtP, sqrtL, sqrtU, addOkb, addXToki);
        require(liq > 0, "liq=0");

        console2.log("== AddLiquidityV4 (pre) ==");
        console2.log("my xToki bal :", TOKI.balanceOf(me));
        console2.log("my OKB bal   :", me.balance);
        console2.log("sqrtP / tick :", sqrtP, uint256(int256(cur)));
        console2.log("tickLower    :", int256(tl));
        console2.log("tickUpper    :", int256(tu));
        console2.log("liquidity    :", uint256(liq));

        vm.startBroadcast(pk);
        // approve 已喺 DeployV4 set 過 max；俾足 native value，router 退返剩
        LP_ROUTER.modifyLiquidity{value: addOkb}(
            key,
            ModifyLiquidityParams({tickLower: tl, tickUpper: tu, liquidityDelta: int256(uint256(liq)), salt: bytes32(0)}),
            "",
            false,
            false
        );
        vm.stopBroadcast();

        console2.log("== AddLiquidityV4 (post) ==");
        console2.log("my xToki bal :", TOKI.balanceOf(me));
        console2.log("my OKB bal   :", me.balance);
    }
}
