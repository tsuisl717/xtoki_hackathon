// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title  IxToki — xToki 對戰平台介面
/// @notice 對賭標的 OKB/USD（由 OkbPriceOracle 提供，settler 餵 Pyth Hermes 真價），籌碼 TOKI。
interface IxToki {
    // ───────────────────────────── Types ─────────────────────────────

    enum Status {
        None, //      0 唔存在
        Open, //      1 已開盤，等緊玩家 B 接單（仲未有起始價）
        Active, //    2 已接單，對戰中
        Settled, //   3 已結算（有贏家或平手）
        Cancelled, // 4 開盤後 A 自己取消，已退款
        Voided //     5 過咗 voidGrace 仍未結算，已退款俾雙方

    }

    /// @dev 開盤者 A 揀 UP/DOWN（aIsUp），接單者 B 自動接相反邊。
    ///      UP = 結算價高過起始價，DOWN = 低過。價用 1e8 精度（1e8 = $1，同 Pyth）。
    struct Battle {
        address playerA;
        address playerB;
        uint128 wager; //       每邊押注額（TOKI）
        bool aIsUp;
        int256 startPrice; //   B 接單一刻 OKB/USD（1e8）；未接單為 0
        uint64 createdAt;
        uint64 startAt;
        uint64 startBlock;
        uint64 expiryBlock; //  到期 block = startBlock + BATTLE_DURATION_BLOCKS
        address winner;
        Status status;
        int256 settlePrice; //  結算 OKB/USD（1e8）；未結算為 0
        string title;
        string description;
    }

    struct PlayerStats {
        uint64 wins;
        uint64 losses;
        uint64 ties;
        uint64 battlesPlayed;
        uint256 totalWagered;
        uint256 totalWon;
    }

    // ───────────────────────────── Events ─────────────────────────────

    event BattleCreated(uint256 indexed id, address indexed playerA, uint128 wager, bool aIsUp);
    event BattleJoined(
        uint256 indexed id, address indexed playerB, int256 startPrice, uint64 startBlock, uint64 expiryBlock
    );
    /// @notice 開盤一刻收嘅 0.3%：burn 通縮 + referral 佣金（雙方各自推薦人）。prize 即時鎖定。
    event FeeTaken(uint256 indexed id, uint256 burned, uint256 referralPaid, uint256 prize);
    event BattleSettled(uint256 indexed id, address indexed winner, int256 settlePrice, uint256 prize, uint256 burnAmt);
    /// @notice 結算價同起始價相等（冇和局）→ 加 block，下一個讀數定生死。
    event BattleExtended(uint256 indexed id, uint64 newExpiryBlock);
    event BattleCancelled(uint256 indexed id);
    event BattleVoided(uint256 indexed id);
    event Claimed(address indexed player, uint256 amount);
    event FeesWithdrawn(address indexed to, uint256 amount);

    event FeeUpdated(uint16 feeBps);
    event TreasuryUpdated(address treasury);
    event MinWagerUpdated(uint256 minWager);
    event VoidGraceUpdated(uint64 voidGrace);

    event ReferrerSet(address indexed player, address indexed referrer);
    event ReferralPaid(address indexed referrer, address indexed referee, uint256 amount);
    event ReferralBpsUpdated(uint16 referralBps);

    // ───────────────────────────── Errors ─────────────────────────────

    error WagerTooSmall();
    error BattleNotOpen();
    error CannotJoinOwnBattle();
    error BattleNotActive();
    error NotExpired();
    error NotVoidable();
    error NothingToClaim();
    error NotCancellable();
    error FeeTooHigh();
    error ZeroAddress();
    error InvalidConfig();
    error ReferrerAlreadySet();
    error BadReferrer();
    error TextTooLong();

    // ───────────────────────────── Actions ─────────────────────────────

    /// @notice 開一場新 battle 並押注。起始價喺有人接單時先定。
    function createBattle(uint128 wager, bool up, string calldata title, string calldata description)
        external
        returns (uint256 id);

    /// @notice 接單（自動接 A 嘅相反邊）：押同額 TOKI，由 oracle 記低當前 OKB/USD 做起始價。
    function joinBattle(uint256 id) external;

    /// @notice 開盤後仲未有人接單，A 自己取消並退款。
    function cancelBattle(uint256 id) external;

    /// @notice 到期後結算：讀 oracle 當前 OKB/USD 同起始價比，判輸贏。任何人都可以 call。
    function settle(uint256 id) external;

    /// @notice 過咗 voidGrace 仍未結算時，退款俾雙方。
    function voidBattle(uint256 id) external;

    /// @notice 提取所有可領取嘅 TOKI（贏得嘅獎金 / 退款）。
    function claim() external returns (uint256 amount);

    /// @notice owner 提取累積手續費去 treasury。
    function withdrawFees() external returns (uint256 amount);

    /// @notice 一次性綁定推薦人（不可改、唔可以係自己 / 零地址）。
    function setReferrer(address referrer) external;

    // ───────────────────────────── Views ─────────────────────────────

    function getBattle(uint256 id) external view returns (Battle memory);
    function getStats(address player) external view returns (PlayerStats memory);
    function playersCount() external view returns (uint256);
    function playerAt(uint256 index) external view returns (address);
    function getLeaderboard(uint256 offset, uint256 limit)
        external
        view
        returns (address[] memory addrs, PlayerStats[] memory statsOut);
}
