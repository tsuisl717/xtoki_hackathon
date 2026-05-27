// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {IxToki} from "./interfaces/IxToki.sol";
import {OkbPriceOracle} from "./OkbPriceOracle.sol";
import {Toki} from "./Toki.sol";

/// @title  xToki ⚡ — OKB/USD 鏈上閃電對戰平台（X Layer）
/// @notice 100-block（~3 分鐘）OKB/USD 升跌對賭。玩家 A 押 TOKI 開盤揀 UP/DOWN，玩家 B 接單
///         （自動接相反邊）；接單一刻由 OkbPriceOracle 記低當前 OKB/USD 做起始價。到期後任何人
///         呼叫 `settle()`，讀 oracle 當前 OKB/USD：升 → UP 贏、跌 → DOWN 贏、打和 → 退款。
///         贏家全拿（pot − 0.3% TOKI burn），通縮。
/// @dev    OKB/USD 由 settler bot 餵 Pyth Hermes 真價入 OkbPriceOracle（X Layer 鏈上冇 Pyth）。
contract xToki is IxToki, Ownable2Step, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    // ───────────────────────────── Constants ─────────────────────────────

    uint16 public constant MAX_FEE_BPS = 500; // 5%
    uint64 public constant BATTLE_DURATION_BLOCKS = 100; // ~3 分鐘（X Layer ~2s/block）
    /// @notice 冇和局：結算價同起始價相等就加呢咁多 block，下一個讀數定生死（~20s）
    uint64 public constant TIEBREAK_BLOCKS = 10;
    uint256 public constant MAX_TITLE_LEN = 80;
    uint256 public constant MAX_DESC_LEN = 200;
    /// @notice oracle 價最舊容忍（秒）；過舊就 settle/join revert（settler 要持續餵價）
    uint64 public constant MAX_PRICE_AGE = 300;

    // ───────────────────────────── Immutables ─────────────────────────────

    /// @notice 籌碼 token（TOKI）
    IERC20 public immutable toki;
    /// @notice OKB/USD push oracle（settler 餵 Pyth Hermes）
    OkbPriceOracle public immutable oracle;

    // ───────────────────────────── Storage ─────────────────────────────

    address public treasury;
    uint16 public feeBps; // 預設 30 = 0.3%
    uint256 public minWager;
    uint64 public voidGrace;
    uint256 public accruedFees;
    uint16 public referralBps;
    uint256 public nextBattleId;

    mapping(uint256 => Battle) private _battles;
    /// @notice 每場鎖定俾贏家嘅獎金（= pot − 0.3%，開盤即定）
    mapping(uint256 => uint256) public prizePool;
    mapping(address => uint256) public claimable;
    mapping(address => PlayerStats) private _stats;
    address[] private _players;
    mapping(address => bool) private _isPlayer;

    mapping(address => address) public referrerOf;
    mapping(address => uint256) public referralEarned;
    mapping(address => uint32) public referralCount;

    // ───────────────────────────── Constructor ─────────────────────────────

    constructor(address _toki, OkbPriceOracle _oracle, address _treasury, uint16 _feeBps, uint256 _minWager)
        Ownable(msg.sender)
    {
        if (_toki == address(0) || address(_oracle) == address(0) || _treasury == address(0)) revert ZeroAddress();
        if (_feeBps > MAX_FEE_BPS) revert FeeTooHigh();

        toki = IERC20(_toki);
        oracle = _oracle;
        treasury = _treasury;
        feeBps = _feeBps;
        minWager = _minWager;
        voidGrace = 7200;
        referralBps = 2000;
        nextBattleId = 1;
    }

    // ───────────────────────────── Player actions ─────────────────────────────

    /// @inheritdoc IxToki
    function createBattle(uint128 wager, bool up, string calldata title, string calldata description)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 id)
    {
        if (wager < minWager || wager == 0) revert WagerTooSmall();
        if (bytes(title).length > MAX_TITLE_LEN || bytes(description).length > MAX_DESC_LEN) revert TextTooLong();

        id = nextBattleId++;
        Battle storage b = _battles[id];
        b.playerA = msg.sender;
        b.wager = wager;
        b.aIsUp = up;
        b.createdAt = uint64(block.timestamp);
        b.status = Status.Open;
        b.title = title;
        b.description = description;

        _registerPlayer(msg.sender);
        toki.safeTransferFrom(msg.sender, address(this), wager);

        emit BattleCreated(id, msg.sender, wager, up);
    }

    /// @inheritdoc IxToki
    function setReferrer(address referrer) external {
        if (referrer == address(0) || referrer == msg.sender) revert BadReferrer();
        if (referrerOf[msg.sender] != address(0)) revert ReferrerAlreadySet();
        referrerOf[msg.sender] = referrer;
        referralCount[referrer] += 1;
        emit ReferrerSet(msg.sender, referrer);
    }

    /// @inheritdoc IxToki
    function joinBattle(uint256 id) external nonReentrant whenNotPaused {
        Battle storage b = _battles[id];
        if (b.status != Status.Open) revert BattleNotOpen();
        if (msg.sender == b.playerA) revert CannotJoinOwnBattle();

        // 接單一刻由 oracle 記低當前 OKB/USD 做起始價；由呢個 block 起計 BATTLE_DURATION_BLOCKS。
        int256 startPrice = oracle.priceNoOlderThan(MAX_PRICE_AGE);
        uint64 nowBlock = uint64(block.number);

        b.playerB = msg.sender;
        b.startPrice = startPrice;
        b.startAt = uint64(block.timestamp);
        b.startBlock = nowBlock;
        b.expiryBlock = nowBlock + BATTLE_DURATION_BLOCKS;
        b.status = Status.Active;

        _registerPlayer(msg.sender);
        toki.safeTransferFrom(msg.sender, address(this), b.wager);
        emit BattleJoined(id, msg.sender, startPrice, nowBlock, b.expiryBlock);

        // 開盤即收 0.3%：雙方各自推薦人各抽自己半注嘅 referralBps，餘額即時 burn（通縮）。
        // prize 即時鎖定 = pot − 0.3%，到期由贏家全取（冇和局，所以一定有贏家）。
        uint256 pot = uint256(b.wager) * 2;
        uint256 fee = (pot * feeBps) / 10_000;
        uint256 refTotal = _payReferralAtStart(b.playerA, fee) + _payReferralAtStart(msg.sender, fee);
        uint256 burnNow = fee - refTotal;
        if (burnNow > 0) Toki(address(toki)).burn(burnNow);
        uint256 prize = pot - fee;
        prizePool[id] = prize;
        emit FeeTaken(id, burnNow, refTotal, prize);
    }

    /// @dev 開盤分推薦佣金：`player` 有推薦人就抽佢半注（fee/2）嘅 referralBps，記入 claimable。
    function _payReferralAtStart(address player, uint256 fee) internal returns (uint256 cut) {
        address r = referrerOf[player];
        if (r == address(0) || referralBps == 0) return 0;
        cut = ((fee / 2) * referralBps) / 10_000;
        if (cut == 0) return 0;
        claimable[r] += cut;
        referralEarned[r] += cut;
        emit ReferralPaid(r, player, cut);
    }

    /// @inheritdoc IxToki
    function cancelBattle(uint256 id) external nonReentrant {
        Battle storage b = _battles[id];
        if (b.status != Status.Open) revert NotCancellable();
        if (msg.sender != b.playerA) revert NotCancellable();

        b.status = Status.Cancelled;
        claimable[b.playerA] += b.wager;
        emit BattleCancelled(id);
    }

    /// @inheritdoc IxToki
    function settle(uint256 id) external nonReentrant {
        Battle storage b = _battles[id];
        if (b.status != Status.Active) revert BattleNotActive();
        if (block.number < b.expiryBlock) revert NotExpired();

        // 結算價 = oracle 當前 OKB/USD（settler 餵 Pyth Hermes）。升 → UP 贏、跌 → DOWN 贏。
        int256 endPrice = oracle.priceNoOlderThan(MAX_PRICE_AGE);

        // 冇和局：結算價同起始價相等 → 加 block，下一個讀數定生死（唔結算、可再 settle）。
        if (endPrice == b.startPrice) {
            uint64 newExpiry = uint64(block.number) + TIEBREAK_BLOCKS;
            b.expiryBlock = newExpiry;
            emit BattleExtended(id, newExpiry);
            return;
        }

        address upPlayer = b.aIsUp ? b.playerA : b.playerB;
        address downPlayer = b.aIsUp ? b.playerB : b.playerA;
        address winner = endPrice > b.startPrice ? upPlayer : downPlayer; // 升 UP / 跌 DOWN
        address loser = winner == b.playerA ? b.playerB : b.playerA;

        b.status = Status.Settled;
        b.winner = winner;
        b.settlePrice = endPrice;

        // 0.3%（burn + referral）開盤已收，prize 已鎖定 → 贏家直接全取，settle 唔再燒。
        uint256 prize = prizePool[id];
        claimable[winner] += prize;
        _recordWin(winner, prize, b.wager);
        _recordLoss(loser, b.wager);
        emit BattleSettled(id, winner, endPrice, prize, 0);
    }

    /// @inheritdoc IxToki
    function voidBattle(uint256 id) external nonReentrant {
        Battle storage b = _battles[id];
        if (b.status != Status.Active) revert BattleNotActive();
        if (block.number <= uint256(b.expiryBlock) + voidGrace) revert NotVoidable();

        b.status = Status.Voided;
        // 0.3% 開盤已收（burn+referral），只可退返扣 fee 後嘅本金（prize 平分俾雙方）。
        uint256 prize = prizePool[id];
        uint256 half = prize / 2;
        claimable[b.playerA] += half;
        claimable[b.playerB] += prize - half; // 餘 1 wei 歸 B
        emit BattleVoided(id);
    }

    /// @inheritdoc IxToki
    function claim() external nonReentrant returns (uint256 amount) {
        amount = claimable[msg.sender];
        if (amount == 0) revert NothingToClaim();
        claimable[msg.sender] = 0;
        toki.safeTransfer(msg.sender, amount);
        emit Claimed(msg.sender, amount);
    }

    /// @inheritdoc IxToki
    function withdrawFees() external onlyOwner nonReentrant returns (uint256 amount) {
        amount = accruedFees;
        if (amount == 0) revert NothingToClaim();
        accruedFees = 0;
        toki.safeTransfer(treasury, amount);
        emit FeesWithdrawn(treasury, amount);
    }

    // ───────────────────────────── Views ─────────────────────────────

    /// @inheritdoc IxToki
    function getBattle(uint256 id) external view returns (Battle memory) {
        return _battles[id];
    }

    /// @inheritdoc IxToki
    function getStats(address player) external view returns (PlayerStats memory) {
        return _stats[player];
    }

    /// @inheritdoc IxToki
    function playersCount() external view returns (uint256) {
        return _players.length;
    }

    /// @inheritdoc IxToki
    function playerAt(uint256 index) external view returns (address) {
        return _players[index];
    }

    /// @inheritdoc IxToki
    function getLeaderboard(uint256 offset, uint256 limit)
        external
        view
        returns (address[] memory addrs, PlayerStats[] memory statsOut)
    {
        uint256 total = _players.length;
        if (offset >= total) return (new address[](0), new PlayerStats[](0));
        uint256 end = offset + limit;
        if (end > total) end = total;
        uint256 n = end - offset;

        addrs = new address[](n);
        statsOut = new PlayerStats[](n);
        for (uint256 i; i < n; ++i) {
            address p = _players[offset + i];
            addrs[i] = p;
            statsOut[i] = _stats[p];
        }
    }

    // ───────────────────────────── Admin ─────────────────────────────

    function setFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh();
        feeBps = newFeeBps;
        emit FeeUpdated(newFeeBps);
    }

    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();
        treasury = newTreasury;
        emit TreasuryUpdated(newTreasury);
    }

    function setMinWager(uint256 newMinWager) external onlyOwner {
        minWager = newMinWager;
        emit MinWagerUpdated(newMinWager);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function setVoidGrace(uint64 newVoidGrace) external onlyOwner {
        if (newVoidGrace == 0) revert InvalidConfig();
        voidGrace = newVoidGrace;
        emit VoidGraceUpdated(newVoidGrace);
    }

    function setReferralBps(uint16 newReferralBps) external onlyOwner {
        if (newReferralBps > 10_000) revert InvalidConfig();
        referralBps = newReferralBps;
        emit ReferralBpsUpdated(newReferralBps);
    }

    // ───────────────────────────── Internal ─────────────────────────────

    function _registerPlayer(address p) internal {
        if (!_isPlayer[p]) {
            _isPlayer[p] = true;
            _players.push(p);
        }
    }

    function _recordWin(address p, uint256 prize, uint256 wager) internal {
        PlayerStats storage s = _stats[p];
        s.wins += 1;
        s.battlesPlayed += 1;
        s.totalWagered += wager;
        s.totalWon += prize;
    }

    function _recordLoss(address p, uint256 wager) internal {
        PlayerStats storage s = _stats[p];
        s.losses += 1;
        s.battlesPlayed += 1;
        s.totalWagered += wager;
    }
}
