// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
// Note: 而家 hardcode salt（off-chain mined via script/mine-hook.mjs）。HookMiner 嘅 MAX_LOOP 16w
// 喺呢個 bytecode space 入面只覆蓋到 salt 31978（已被 v3 hook 占用），下個 free salt 喺 178077。
// 換 treasury 或 PoolManager 就要重新 mine 同更新 HOOK_SALT。
import {LiquidityAmounts} from "@uniswap/v4-periphery/src/libraries/LiquidityAmounts.sol";

import {TokiFeeHook} from "../src/TokiFeeHook.sol";
import {OkbPriceOracle} from "../src/OkbPriceOracle.sol";
import {Toki} from "../src/Toki.sol";
import {SatoBlitz} from "../src/SatoBlitz.sol";

/// @notice 真‧Uniswap v4 部署（X Layer mainnet canonical PoolManager + native OKB 池）。
///   xToki/native-OKB 池掛 TokiFeeHook；mint OKB 全入 reserve（owner withdrawReserveForPOL 提）。
///   用法：forge script script/DeployV4.s.sol:DeployV4 --rpc-url https://rpc.xlayer.tech --broadcast
contract DeployV4 is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    // X Layer mainnet 官方 Uniswap v4 PoolManager（chain 196）
    IPoolManager constant PM = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address treasury = vm.envOr("TREASURY", deployer);
        address settler = vm.envOr("SETTLER", 0x669c01687dD0864601a3e18a610f9e25df41e29c);
        uint256 feeBps = vm.envOr("FEE_BPS", uint256(30));
        uint256 minWager = vm.envOr("MIN_WAGER", uint256(1 ether));
        uint256 seedOkb = vm.envOr("SEED_OKB", uint256(0.05 ether)); // seed mint xToki 嘅 OKB（做 LP 嘅 xToki 邊）
        uint256 lpOkb = vm.envOr("LP_OKB", uint256(0.05 ether)); //     加 LP 預備嘅 native OKB（OKB 邊；router 退返剩）

        vm.startBroadcast(pk);

        Toki toki = new Toki(treasury);
        OkbPriceOracle oracle = new OkbPriceOracle(settler);

        // TokiFeeHook 對住 canonical PM 挖址（afterSwap + returnsDelta flags = 68）
        uint160 flags = uint160(Hooks.AFTER_SWAP_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG);
        bytes32 salt = bytes32(uint256(178077)); // off-chain mined（mine-hook.mjs）
        TokiFeeHook hook = new TokiFeeHook{salt: salt}(PM, treasury);
        require((uint160(address(hook)) & 0x3fff) == flags, "hook flags mismatch");

        // seed mint：用 native OKB 沿曲線 mint xToki（全入 reserve）
        toki.mint{value: seedOkb}();

        // 池：currency0 = native OKB (address(0))、currency1 = xToki（address(0) 必定最細）
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(address(toki)),
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });

        // init @ 曲線現價：pool price = token1/token0 = xToki per OKB = 1e18 / spotPrice(OKB per xToki, 1e18定點)
        uint256 spot = toki.spotPrice();
        uint160 sqrtPriceX96 = uint160(Math.sqrt(Math.mulDiv(1e18, uint256(1) << 192, spot)));
        PM.initialize(key, sqrtPriceX96);

        // routers 指向 canonical PM
        PoolModifyLiquidityTest lpRouter = new PoolModifyLiquidityTest(PM);
        PoolSwapTest swapRouter = new PoolSwapTest(PM);
        toki.approve(address(lpRouter), type(uint256).max);
        toki.approve(address(swapRouter), type(uint256).max);

        // 加 native LP（窄範圍兜住現價）：由實際 seed mint 出嚟嘅 xToki + lpOkb 預算，
        // 用 LiquidityAmounts 計返正確 liquidityDelta（唔好再用 dust 固定值）。俾足 native value，router 退返剩。
        int24 cur = TickMath.getTickAtSqrtPrice(sqrtPriceX96);
        int24 tl = (cur / 60) * 60 - 600;
        int24 tu = (cur / 60) * 60 + 600;
        uint160 sqrtL = TickMath.getSqrtPriceAtTick(tl);
        uint160 sqrtU = TickMath.getSqrtPriceAtTick(tu);
        uint256 lpXToki = toki.balanceOf(deployer); // 全部 seed mint 出嚟嘅 xToki 落 LP
        uint128 lpLiq = LiquidityAmounts.getLiquidityForAmounts(sqrtPriceX96, sqrtL, sqrtU, lpOkb, lpXToki);
        require(lpLiq > 0, "lpLiq=0");
        lpRouter.modifyLiquidity{value: lpOkb}(
            key,
            ModifyLiquidityParams({tickLower: tl, tickUpper: tu, liquidityDelta: int256(uint256(lpLiq)), salt: bytes32(0)}),
            "",
            false,
            false
        );

        SatoBlitz game = new SatoBlitz(address(toki), oracle, treasury, uint16(feeBps), minWager);
        toki.setGame(address(game));

        vm.stopBroadcast();

        console2.log("== X Layer mainnet (canonical v4) ==");
        console2.log("PoolManager  :", address(PM));
        console2.log("TokiFeeHook  :", address(hook));
        console2.log("Toki (xToki) :", address(toki));
        console2.log("OkbPriceOracle:", address(oracle));
        console2.log("xToki game   :", address(game));
        console2.log("LP router    :", address(lpRouter));
        console2.log("Swap router  :", address(swapRouter));
        console2.log("sqrtPriceX96 :", sqrtPriceX96);
        console2.log("init tick    :", cur);
        console2.log("-> NEXT_PUBLIC_GAME_ADDRESS=", address(game));
        console2.log("-> NEXT_PUBLIC_TOKEN_ADDRESS=", address(toki));
        console2.log("-> NEXT_PUBLIC_OKB_ORACLE=", address(oracle));
    }
}
