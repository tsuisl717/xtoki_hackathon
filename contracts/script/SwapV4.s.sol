// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

import {Toki} from "../src/Toki.sol";

/// @notice 試 swap：用 native OKB 經 canonical v4 池買 xToki（zeroForOne）。
///   先讀池 in-range liquidity（證明「開咗盤」）→ 再做一筆 exactInput swap。
///   先 simulate（唔加 --broadcast）；ave.ai 唔顯示 ≠ 池未開，呢個先係 ground truth。
contract SwapV4 is Script {
    using StateLibrary for IPoolManager;

    IPoolManager constant PM = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);
    Toki constant TOKI = Toki(0xf54C9BFC1F95Eafa8Fe9E71d30de0391BCF6220a);
    PoolSwapTest constant SWAP_ROUTER = PoolSwapTest(0x74CF91cBa2d1ba69449B31c53f2C47e0843bb4de);
    IHooks constant HOOK = IHooks(0xE39456b7Dc30698a98E0B955d65B38c562F7c044);

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address me = vm.addr(pk);
        bool sell = vm.envOr("SELL", false); // true = 賣 xToki→OKB（同前端一樣 oneForZero）
        uint256 amtOkb = vm.envOr("SWAP_OKB", uint256(0.005 ether)); // buy: exactInput OKB
        uint256 amtTok = vm.envOr("SWAP_XTOKI", uint256(100 ether)); // sell: exactInput xToki

        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(address(TOKI)),
            fee: 3000,
            tickSpacing: 60,
            hooks: HOOK
        });
        PoolId id = key.toId();

        (uint160 sqrtP, int24 tick,,) = PM.getSlot0(id);
        uint128 liq = PM.getLiquidity(id);
        console2.log("== pool state (proves open) ==");
        console2.log("sell?        :", sell);
        console2.log("sqrtPriceX96 :", sqrtP);
        console2.log("tick         :", int256(tick));
        console2.log("in-range liq :", uint256(liq)); // > 0 => 開咗盤、可交易
        console2.log("my OKB  (pre):", me.balance);
        console2.log("my xToki(pre):", TOKI.balanceOf(me));

        vm.startBroadcast(pk);
        if (sell) {
            // 賣 xToki(1) → OKB(0)：oneForZero、exactInput、limit = MAX-1（同前端 onSell 一致）
            SWAP_ROUTER.swap(
                key,
                SwapParams({
                    zeroForOne: false,
                    amountSpecified: -int256(amtTok),
                    sqrtPriceLimitX96: TickMath.MAX_SQRT_PRICE - 1
                }),
                PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
                ""
            );
        } else {
            // 買：OKB(0) → xToki(1)、exactInput
            SWAP_ROUTER.swap{value: amtOkb}(
                key,
                SwapParams({
                    zeroForOne: true,
                    amountSpecified: -int256(amtOkb),
                    sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
                }),
                PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
                ""
            );
        }
        vm.stopBroadcast();

        console2.log("== after swap ==");
        console2.log("my OKB  (post):", me.balance);
        console2.log("my xToki(post):", TOKI.balanceOf(me));
    }
}
