// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title  xToki (TOKI) — 用 native OKB mint 嘅籌碼 token
/// @notice Mint 流程：用家俾 OKB → 抽 0.3% 俾 treasury（你）→ 餘下 OKB 入 reserve 做
///         TOKI/OKB pool 嘅 POL（協議自有流動性）種子 → 按 bonding curve mint TOKI 俾用家。
///         玩家用 TOKI 喺 X-Blitz battle 落注；每場結算燒 0.3% TOKI（通縮）。
/// @dev    Primary mint 係獨立合約（sqrt bonding curve，前期升得快 = 早期金庫累積快），
///         唔經 v4 custom curve hook，所以安全。Secondary trading 行 TOKI/OKB v4 池。
///
///         曲線數學（全程只用 sqrt，無需 cube root）：
///           spot price   p(s) = sqrt(s) / SCALE_R          （OKB per TOKI，s = supply in wei）
///           累積 reserve  R(s) = ∫₀ˢ p = (2/3)·s^1.5 / SCALE_R   （wei OKB）
///         mint 收 net OKB → 二分搜尋最大 s1 令 R(s1) ≤ R(s0)+net；tokiOut = s1 - s0。
///         concave（前期斜率大、愈後愈平），相對 linear 早期同量 OKB 買到少啲 token、
///         即早期單價貴 → 賣出嘅 token 為金庫/reserve 募集更多資金。
contract Toki is ERC20 {
    /// @notice 硬上限 21,000,000
    uint256 public constant MAX_SUPPLY = 21_000_000 ether;
    /// @notice sqrt 曲線常數：p(s)=sqrt(s)/SCALE_R。校準到「0.05 OKB ≈ 1.8k TOKI（起步）」、
    ///         全 21M mint 滿約募 64k OKB；cap 現價 ~0.0046 OKB/TOKI。
    uint256 public constant SCALE_R = 1e15;
    /// @notice Mint 手續費（0.3%，俾 treasury）
    uint16 public constant MINT_FEE_BPS = 30;

    /// @notice 手續費收款（你）
    address public immutable treasury;
    /// @notice 只有 game 可以 burn（battle 結算嘅 0.3% 通縮）
    address public game;
    /// @notice 累積嘅 OKB backing（扣 fee 後），做 TOKI/OKB POL 種子
    uint256 public reserve;

    error CapExceeded();
    error NotGame();
    error NotTreasury();
    error ZeroValue();
    error GameAlreadySet();
    error TransferFailed();

    event Minted(address indexed to, uint256 okbIn, uint256 tokiOut, uint256 fee);
    event Burned(uint256 amount);
    event ReserveToPOL(address indexed to, uint256 amount);

    constructor(address _treasury) ERC20("xTest", "XTEST") {
        if (_treasury == address(0)) revert ZeroValue();
        treasury = _treasury;
    }

    /// @notice 一次性綁定 game 合約（burn 授權者）。只准 treasury（部署者）set，防 front-run。
    function setGame(address g) external {
        if (msg.sender != treasury) revert NotTreasury();
        if (game != address(0)) revert GameAlreadySet();
        game = g;
    }

    /// @notice 用 native OKB mint TOKI：抽 0.3% 俾 treasury，餘下 net 入 reserve（POL 種子），
    ///         按 sqrt 曲線 mint。二分搜尋最大 s1 令 R(s1) ≤ R(s0)+net（R 只用 sqrt，無 cube root）。
    function mint() external payable returns (uint256 tokiOut) {
        if (msg.value == 0) revert ZeroValue();
        uint256 fee = (msg.value * MINT_FEE_BPS) / 10_000;
        uint256 net = msg.value - fee;

        uint256 s0 = totalSupply();
        uint256 target = _reserveAt(s0) + net;
        if (target > _reserveAt(MAX_SUPPLY)) revert CapExceeded();

        // 二分搜尋：最大 s1 ∈ [s0, MAX_SUPPLY] 令 R(s1) ≤ target
        uint256 lo = s0;
        uint256 hi = MAX_SUPPLY;
        while (lo < hi) {
            uint256 mid = (lo + hi + 1) >> 1;
            if (_reserveAt(mid) <= target) lo = mid;
            else hi = mid - 1;
        }
        tokiOut = lo - s0;
        if (tokiOut == 0) revert ZeroValue(); // OKB 太少，連 1 wei TOKI 都買唔到

        // 0.3% fee → treasury 錢包（即時）；net → reserve（owner 之後 withdrawReserveForPOL 提去加 LP / 穩價）。
        // CEI：先改 state（reserve + mint），最後先做外部 call，防 treasury 重入。
        reserve += net;
        _mint(msg.sender, tokiOut);

        (bool ok,) = treasury.call{value: fee}("");
        if (!ok) revert TransferFailed();

        emit Minted(msg.sender, msg.value, tokiOut, fee);
    }

    /// @notice 累積 reserve 曲線 R(s) = (2/3)·s^1.5 / SCALE_R（wei OKB）。單調遞增，二分搜尋用。
    function _reserveAt(uint256 s) internal pure returns (uint256) {
        if (s == 0) return 0;
        // 2·s·sqrt(s) / (3·SCALE_R)；用 mulDiv 防中間 overflow（s^1.5 最大 ~1e38）
        return Math.mulDiv(2 * s, Math.sqrt(s), 3 * SCALE_R);
    }

    /// @notice Battle 結算通縮：game 燒走自己持有（pot）嘅 TOKI。
    function burn(uint256 amount) external {
        if (msg.sender != game) revert NotGame();
        _burn(msg.sender, amount);
        emit Burned(amount);
    }

    /// @notice treasury 提取 reserve OKB 去 seed / add TOKI/OKB POL pool。
    function withdrawReserveForPOL(address to, uint256 amount) external {
        if (msg.sender != treasury) revert NotTreasury();
        reserve -= amount;
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit ReserveToPOL(to, amount);
    }

    /// @notice 地板價 = reserve / supply（供應 0 時為 0）。
    function floorPrice() external view returns (uint256) {
        uint256 s = totalSupply();
        return s == 0 ? 0 : Math.mulDiv(reserve, 1e18, s);
    }

    /// @notice 即時曲線現價 p(s) = sqrt(supply) / SCALE_R（OKB per TOKI，1e18 定點）。
    function spotPrice() external view returns (uint256) {
        return Math.mulDiv(Math.sqrt(totalSupply()), 1e18, SCALE_R);
    }
}
