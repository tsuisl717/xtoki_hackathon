// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title  xToki (TOKI) — sqrt bonding-curve 籌碼 token，曲線雙向（mint + sell-back）
/// @notice
///     Mint：俾 OKB → 0.3% → treasury，net → reserve（鎖死做 backing） → 沿 sqrt 曲線 mint。
///     Sell：燒 xToki 沿曲線退 OKB → 0.3% → treasury，net → 用家。**呢個係用家嘅 deep exit**，
///           唔再受 v4 池嘅 LP 深度限制。
///     Battle burn（game-only）：燒 token 但唔退錢 → 產生 reserve surplus（通縮 dividend）。
///     `withdrawReserveForPOL` 鎖住 backing：treasury 只可以提 `reserve − R(supply)` 嘅 **surplus**，
///           backing 永遠 ≥ 曲線需要，**保證每個用家都 sell 得返自己嗰份**。
/// @dev    曲線數學（純 sqrt，無需 cube root）：
///           p(s) = sqrt(s) / SCALE_R              （OKB per xToki，1e18 定點）
///           R(s) = (2/3)·s^1.5 / SCALE_R          （wei OKB；用 mulDiv 防中間 overflow）
///         Mint：搜尋最大 s1 ∈ [s0, MAX_SUPPLY] 令 R(s1) ≤ R(s0) + net
///         Sell：refund = R(s0) − R(s0 − amount)（直接計，唔使搜尋）
contract Toki is ERC20 {
    /// @notice 硬上限 21,000,000
    uint256 public constant MAX_SUPPLY = 21_000_000 ether;
    /// @notice sqrt 曲線常數
    uint256 public constant SCALE_R = 1e15;
    /// @notice Mint 手續費（0.3%，俾 treasury）
    uint16 public constant MINT_FEE_BPS = 30;
    /// @notice Sell 手續費（0.3%，俾 treasury；同 mint 對稱 → round-trip ~0.6%）
    uint16 public constant SELL_FEE_BPS = 30;

    /// @notice 手續費收款（部署者）
    address public immutable treasury;
    /// @notice 只有 game 可以 burn（battle 結算嘅通縮，唔退錢）
    address public game;
    /// @notice 累積嘅 OKB backing：必定 ≥ R(totalSupply)，差額 = surplus（treasury 可提）
    uint256 public reserve;

    error CapExceeded();
    error NotGame();
    error NotTreasury();
    error ZeroValue();
    error GameAlreadySet();
    error TransferFailed();
    /// @dev sell 嘅曲線退錢比 reserve 大（理論上唔會發生，除非 storage 寫壞咗；保險）
    error InsufficientReserve();
    /// @dev `withdrawReserveForPOL` 提走會令 reserve < R(supply)，破壞 backing 不變式
    error UndercollateralizedReserve();
    /// @dev sell 得返嘅 OKB 少過用家設嘅 `minOkbOut`
    error SlippageExceeded();

    event Minted(address indexed to, uint256 okbIn, uint256 tokiOut, uint256 fee);
    event Sold(address indexed from, uint256 tokiIn, uint256 okbOut, uint256 fee);
    event Burned(uint256 amount);
    event ReserveToPOL(address indexed to, uint256 amount);

    constructor(address _treasury) ERC20("xToki", "TOKI") {
        if (_treasury == address(0)) revert ZeroValue();
        treasury = _treasury;
    }

    /// @notice 一次性綁定 game 合約（burn 授權者）。只准 treasury，防 front-run。
    function setGame(address g) external {
        if (msg.sender != treasury) revert NotTreasury();
        if (game != address(0)) revert GameAlreadySet();
        game = g;
    }

    // ───────────────────────────── Buy / Sell along curve ─────────────────────────────

    /// @notice 用 native OKB 沿曲線 mint xToki。抽 0.3% → treasury，net → reserve。
    function mint() external payable returns (uint256 tokiOut) {
        if (msg.value == 0) revert ZeroValue();
        uint256 fee = (msg.value * MINT_FEE_BPS) / 10_000;
        uint256 net = msg.value - fee;

        uint256 s0 = totalSupply();
        uint256 target = _reserveAt(s0) + net;
        if (target > _reserveAt(MAX_SUPPLY)) revert CapExceeded();

        // 二分搜尋：最大 s1 令 R(s1) ≤ target
        uint256 lo = s0;
        uint256 hi = MAX_SUPPLY;
        while (lo < hi) {
            uint256 mid = (lo + hi + 1) >> 1;
            if (_reserveAt(mid) <= target) lo = mid;
            else hi = mid - 1;
        }
        tokiOut = lo - s0;
        if (tokiOut == 0) revert ZeroValue();

        // CEI：state 先改，最後外部 call
        reserve += net;
        _mint(msg.sender, tokiOut);

        (bool ok,) = treasury.call{value: fee}("");
        if (!ok) revert TransferFailed();

        emit Minted(msg.sender, msg.value, tokiOut, fee);
    }

    /// @notice 燒 xToki 沿曲線退 native OKB。抽 0.3% → treasury，net → 用家。
    ///         backing 鎖死保證 reserve 一定俾得起，**冇 slippage、冇 LP 池深度限制**。
    /// @param  amount      燒嘅 xToki（必須 ≤ caller 嘅 balance）
    /// @param  minOkbOut   最低接受嘅淨 OKB（防 front-run / concurrent burn 攤薄 refund）
    /// @return okbOut      你收返嘅 native OKB（扣 fee 後）
    function sell(uint256 amount, uint256 minOkbOut) external returns (uint256 okbOut) {
        if (amount == 0) revert ZeroValue();
        uint256 s0 = totalSupply();
        // _burn 會 check balanceOf ≥ amount，所以 amount > supply 嘅 case 已 covered
        uint256 grossRefund = _reserveAt(s0) - _reserveAt(s0 - amount);
        if (grossRefund == 0) revert ZeroValue(); // amount 太細，curve round-down 到 0
        if (grossRefund > reserve) revert InsufficientReserve(); // 保險：唔應該發生

        uint256 fee = (grossRefund * SELL_FEE_BPS) / 10_000;
        okbOut = grossRefund - fee;
        if (okbOut < minOkbOut) revert SlippageExceeded();

        // CEI：state 先改，再外部 call
        reserve -= grossRefund;
        _burn(msg.sender, amount);

        if (fee > 0) {
            (bool ok1,) = treasury.call{value: fee}("");
            if (!ok1) revert TransferFailed();
        }
        (bool ok2,) = msg.sender.call{value: okbOut}("");
        if (!ok2) revert TransferFailed();

        emit Sold(msg.sender, amount, okbOut, fee);
    }

    // ───────────────────────────── Battle deflation / POL ─────────────────────────────

    /// @notice 累積 reserve 曲線 R(s) = (2/3)·s^1.5 / SCALE_R（wei OKB）。
    function _reserveAt(uint256 s) internal pure returns (uint256) {
        if (s == 0) return 0;
        return Math.mulDiv(2 * s, Math.sqrt(s), 3 * SCALE_R);
    }

    /// @notice Battle 結算通縮：game 燒走自己持有（pot）嘅 TOKI、**唔退錢**。
    ///         令 reserve > R(supply)，產生 surplus 俾 treasury 拎去做 POL。
    function burn(uint256 amount) external {
        if (msg.sender != game) revert NotGame();
        _burn(msg.sender, amount);
        emit Burned(amount);
    }

    /// @notice treasury 提取 reserve 嘅 **surplus**（=`reserve − R(supply)`）做 POL / LP seed。
    ///         backing portion 永遠唔可以動，**保證 sell 唔會 bankrupt 個合約**。
    function withdrawReserveForPOL(address to, uint256 amount) external {
        if (msg.sender != treasury) revert NotTreasury();
        if (to == address(0)) revert ZeroValue();
        uint256 minReserve = _reserveAt(totalSupply());
        // 提走之後 reserve 仍要 ≥ R(supply)
        if (reserve < minReserve + amount) revert UndercollateralizedReserve();
        reserve -= amount;
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit ReserveToPOL(to, amount);
    }

    // ───────────────────────────── Views ─────────────────────────────

    /// @notice 可提取嘅 surplus（reserve − R(supply)）。0 = 暫時冇 surplus、treasury 無得郁。
    function withdrawableSurplus() external view returns (uint256) {
        uint256 minReserve = _reserveAt(totalSupply());
        return reserve > minReserve ? reserve - minReserve : 0;
    }

    /// @notice 地板價 = reserve / supply。Battle burn 令 supply 跌 → floor 升。
    function floorPrice() external view returns (uint256) {
        uint256 s = totalSupply();
        return s == 0 ? 0 : Math.mulDiv(reserve, 1e18, s);
    }

    /// @notice 即時曲線現價 p(s) = sqrt(supply) / SCALE_R。
    function spotPrice() external view returns (uint256) {
        return Math.mulDiv(Math.sqrt(totalSupply()), 1e18, SCALE_R);
    }

    /// @notice 預估 sell 退錢（淨額，扣 fee 後）。前端報價用。
    function quoteSell(uint256 amount) external view returns (uint256 okbOut, uint256 fee) {
        uint256 s0 = totalSupply();
        if (amount == 0 || amount > s0) return (0, 0);
        uint256 gross = _reserveAt(s0) - _reserveAt(s0 - amount);
        fee = (gross * SELL_FEE_BPS) / 10_000;
        okbOut = gross - fee;
    }
}
