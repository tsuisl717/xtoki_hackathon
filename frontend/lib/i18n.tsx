"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Locale = "zh" | "en";

const STORE_KEY = "xtoki.locale";
const DEFAULT_LOCALE: Locale = "zh";

type Dict = Record<string, string>;

/** 簡體中文 + English。zh = 書面簡中（非廣東話）。 */
const MESSAGES: Record<Locale, Dict> = {
  zh: {
    // common
    "common.loading": "加载中…",
    "common.you": "你",
    "common.connectWallet": "连接钱包",

    // language switch
    "lang.zh": "简中",
    "lang.en": "EN",

    // nav
    "nav.lobby": "大厅",
    "nav.create": "开盘",
    "nav.leaderboard": "排行榜",
    "nav.referral": "推荐",
    "nav.claim": "领取",
    "nav.whitepaper": "白皮书",
    "nav.admin": "金库",

    // footer
    "footer.text":
      "x-toki · 完全 on-chain escrow · uniswap v4 okb/usd oracle · 不是投资建议，玩得开心",

    // status
    "status.none": "—",
    "status.open": "等待接单",
    "status.active": "对战中",
    "status.settled": "已结算",
    "status.cancelled": "已取消",
    "status.voided": "已作废退款",

    // lobby tabs
    "tab.open": "等待接单",
    "tab.active": "对战中",
    "tab.all": "全部",
    "tab.mine": "我的",

    // lobby about / how-to（內文用 locale-conditional JSX，只留 section tag）
    "lobby.about.tag": "§ 关于 · 关于本项目",
    "lobby.howto.tag": "玩法",

    // lobby controls
    "lobby.loading": "加载对战中…",
    "lobby.empty": "这里暂时没有对战",
    "lobby.beFirst": "做第一个开盘的人 →",
    "lobby.sort": "排序",
    "lobby.sort.new": "最新",
    "lobby.sort.pool": "奖池最大",
    "lobby.prev": "上一页",
    "lobby.next": "下一页",
    "lobby.create": "＋ 开一场对战",

    // card
    "card.duel": "对战",
    "card.matchStatus": "对战状态",
    "card.entryPrice": "起始价",
    "card.prizePool": "总奖池",
    "card.waiting": "等待中…",
    "card.pending": "● 等待接单",
    "card.join": "接单 →",
    "card.countdown": "结算倒数",
    "card.refunded": "已退款",
    "card.refund": "退款",
    "card.payout": "彩金",
    "card.wins": "胜出",

    // block countdown
    "countdown.ready": "可结算 ✅",
    "countdown.zero": "0 block",
    "countdown.left": "{n} 个 block (~{s}s)",

    // bar
    "bar.counting": "🔓 倒数中…",
    "bar.remainPrefix": "🔓 还剩 ",
    "bar.remainSuffix": " 个 block 开奖（~{s}s）",
    "bar.ready": "⏰ 区块已足 — 等待结算开奖…",
    "bar.start": "起始",
    "bar.live": "即时",
    "bar.settle": "结算",
    "bar.pendingStart": "起始价待定 — 等待对手接单",
    "bar.leads": "领先",
    "bar.wins": "胜出",
    "bar.even": "⚖️ 势均力敌",

    // create
    "create.connectFirst": "连接钱包后即可开盘",
    "create.title": "开一场对战",
    "create.introA": "你是",
    "create.introPlayerA": "玩家 A（发起者）",
    "create.introB":
      "，先选定预测方向，对手会自动预测相反方向。对手接单的一刻记录 OKB/USD 为起始价，并开始计算 ",
    "create.introBlocks": "100 个 block（约 3 分钟）",
    "create.introC": "。",
    "create.chooseDir": "你预测哪个方向？",
    "create.upHint": "预测 ~3 分钟后上升",
    "create.downHint": "预测 ~3 分钟后下跌",
    "create.stakeLabel": "投入金额 (xToki，每边)",
    "create.balance": "余额：{v} xToki",
    "create.winReturn": "预测正确可得 ≈ {v} xToki（已扣 0.3% 手续费）",
    "create.minStake": "最低押注 {v} xToki",
    "create.tooSmall": "押注不可少于 {v} xToki",
    "create.insufficient": "余额不足 — 请先在首页 mint xToki",
    "create.approve": "1️⃣ 授权 xToki",
    "create.approving": "授权中…",
    "create.openUp": "⚡ 开盘（预测 UP 📈）",
    "create.openDown": "⚡ 开盘（预测 DOWN 📉）",
    "create.opening": "开盘中…",
    "create.titleLabel": "房间标题（可选）",
    "create.titlePlaceholder": "OKB 冲上月球 🚀",
    "create.descLabel": "描述（可选）",
    "create.descPlaceholder": "说说你为什么看升 / 看跌…",

    // battle detail
    "battle.notFound": "找不到对战 #{id}…",
    "battle.back": "← 返回大厅",
    "battle.subtitle": "市场价格预测竞赛",
    "battle.matchDetails": "对战详情",
    "battle.startPrice": "起始价",
    "battle.settlePrice": "结算价",
    "battle.prizePool": "总奖池",
    "battle.wagerPerSide": "每边投入",
    "battle.prediction": "预测：",
    "battle.waitingOpp": "等待对手…",
    "battle.leadingNow": "🔥 领先中",
    "battle.failJoin": "接单失败：{e}",
    "battle.failSettle": "结算失败：{e}",
    "battle.winnerLabel": "胜出者：",
    "battle.pendingInfo": "⏳ 等待对手接单 — 接单一刻定起始价，即计 100 个 block (~3 分钟)",
    "battle.closedRefund": "{status}（投入已退回可领取）",
    "battle.result": "结果",
    "battle.calcPayout": "结算彩金",
    "battle.refundLabel": "退回投入",
    "battle.nothingToClaim": "无待领",
    "battle.claimReward": "领取彩金",
    "battle.settledNote": "本场对战已结算",
    "battle.insufficientXToki": "xToki 余额不足",
    "battle.join": "接单（预测 {side}）",
    "battle.joining": "接单中…",
    "battle.cancelOpen": "取消开盘并退款",
    "battle.canceling": "取消中…",
    "battle.settle": "🔮 结算",
    "battle.settling": "结算中…",
    "battle.autoSettling": "⏰ 区块已足 — 自动开奖中…",
    "battle.activeWait": "对战中 — 等到期才可结算",
    "battle.void": "⚠️ 太久未结算 — 作废并退款双方",
    "battle.voiding": "处理中…",
    "battle.claimAmt": "领取 {v} xToki",
    "battle.claiming": "提取中…",
    "battle.footerNote":
      "起始价 = B 接单一刻的 OKB/USD（Pyth 预言机）。到期任何人可 call 结算，读预言机定胜负（相等则延长，下一个读数定生死），赢家自己领取。",

    // leaderboard
    "lb.title": "排行榜",
    "lb.subtitle": "按净利（赢得奖金 − 累计投入）排名。",
    "lb.empty": "还没有对战纪录",
    "lb.player": "玩家",
    "lb.wlt": "胜/负/和",
    "lb.winRate": "胜率",
    "lb.net": "净利 (xToki)",

    // faucet
    "faucet.title": "Mint xToki with OKB",
    "faucet.intro": "用 OKB 经 bonding curve mint xToki（抽 0.3% 入金库）。手上有 xToki 就可以去开盘 / 接单 battle。",
    "faucet.connectFirst": "连接钱包后即可 mint",
    "faucet.yourXToki": "你的 xToki",
    "faucet.floor": "地板价 (OKB)",
    "faucet.spot": "现价 (OKB)",
    "faucet.curve": "Bonding curve · 愈买愈贵",
    "faucet.mintAmount": "投入 OKB 数量",
    "faucet.minting": "Mint 中…",
    "faucet.getAmt": "⚡ 用 {v} OKB mint xToki",
    "faucet.success": "✅ 到手！现在去开盘吧 ⚡",

    // mint widget（swap-style）
    "mint.tabMint": "mint",
    "mint.tabBurn": "burn",
    "mint.burnSoon": "暂未开放（曲线只升不卖；卖出去 xToki/OKB 池）",
    "mint.pay": "支付",
    "mint.bal": "余额",
    "mint.max": "最大",
    "mint.minting": "铸造",
    "mint.for": "用",
    "mint.priceImpact": "价格冲击",
    "mint.avg": "均价",
    "mint.vsSpot": "高于现价",
    "mint.tradeUni": "去 Uniswap 交易",
    "mint.action": "Mint xToki",
    "mint.callsVia": "经 xToki bonding curve 合约 mint",
    "mint.tabSell": "卖出",
    "mint.receive": "卖出",
    "mint.sellEst": "约收到",
    "mint.beforeSlip": "未计滑点",
    "mint.approve": "授权 xToki",
    "mint.approving": "授权中…",
    "mint.sellAction": "卖出 xToki",
    "mint.selling": "卖出中…",
    "mint.insufficient": "余额不足",
    "mint.sellThin": "⚠ 池流动性较薄，大额卖出滑点大，建议小额测试",
    "mint.sellVia": "经 v4 池卖出（0.3% → 金库 + 0.3% LP）",
    "mint.sellSuccess": "卖出成功 ✓",
    "mint.feeLine": "− 0.3% 手续费 → 金库",

    // economy flow chart
    "econ.title": "经济模型",
    "econ.subtitle": "OKB ⇄ xToki ⇄ 对战：三条 0.3% 收费 + 通缩，金库回流稳价。",
    "econ.mintT": "Mint（OKB → xToki）",
    "econ.mintFee": "0.3% 手续费入金库",
    "econ.mintPol": "99.7% OKB 入储备（POL，撑 xToki/OKB 池流动性）",
    "econ.battleT": "OKB/USD 预测",
    "econ.battleWin": "赢家全拿彩池（− 0.3%）；冇和局",
    "econ.battleBurn": "开盘即抽 0.3%：通缩烧走",
    "econ.battleRef": "有推荐人：0.06% 给推荐人 + 0.24% 烧",
    "econ.swapT": "二级买卖（xToki/OKB v4 池）",
    "econ.swapFee": "每笔 swap 0.3% → 金库（TokiFeeHook）",
    "econ.flowTo": "手续费汇流落金库 ↓",
    "econ.treasuryT": "金库（Treasury）",
    "econ.treasuryAcc": "累积 OKB：mint 0.3% + swap 0.3%",
    "econ.treasuryOps": "币价偏离 mint 价时手动操作：回购 / 铸币 / 抛售 / 搞活动刺激 mint —— 稳定币价。",
    "econ.burnNote": "对战 burn 令 xToki 总量递减（通缩）",
    "econ.tagTreasury": "金库",
    "econ.tagBurn": "Burn",
    "econ.tagRef": "推荐人",
    "econ.tagPol": "流动性",

    // admin
    "admin.title": "🏦 金库",
    "admin.intro": "提取 Toki 合约的 native OKB 储备（mint 的 99.7%，POL backing）。只有 Toki treasury 地址可提，用来加 LP / 稳价。",
    "admin.reserveLabel": "储备 OKB（POL backing）",
    "admin.reserveNote": "mint 收的 99.7% native OKB，累积在 Toki 合约",
    "admin.amountLabel": "提取数量（OKB，留空 = 全部）",
    "admin.max": "全部",
    "admin.withdrawBtn": "提取 {v} OKB 到 treasury",
    "admin.reserveEmpty": "储备暂时空",
    "admin.notTreasury": "只有 Toki treasury 地址可提取",
    "admin.connectFirst": "请先连接钱包",
    "admin.notOwner": "🔒 你不是合约 owner，无权提取金库。",
    "admin.accrued": "金库累积手续费",
    "admin.toTreasury": "Treasury 地址",
    "admin.withdrawing": "提取中…",
    "admin.empty": "金库暂时空",
    "admin.withdraw": "🏦 提取 {v} xToki",
    "admin.success": "✅ 已提取到 treasury",

    // claim 页
    "claim.title": "领取奖金",
    "claim.intro": "你赢得的奖金、取消 / 作废的退款、以及推荐佣金都会累积在这里。一次过领取全部到你的钱包。",
    "claim.connectFirst": "连接钱包后即可领取",
    "claim.balanceLabel": "可领取总额",
    "claim.empty": "暂时没有可领取",
    "claim.btn": "一次过领取 {v} xToki",
    "claim.success": "✅ 已领取到你的钱包！",
    "claim.note": "所有待领余额会一次过领取（合约以单一余额结算，非逐场）。",
    "claim.goClaim": "去领取页领取 →",

    // referral
    "ref.title": "推荐奖励",
    "ref.intro":
      "分享你的推荐连结。被你推荐的玩家每次赢得对战，你就从该场销毁的 0.3%（burn）中抽 {pct}%，自动记入你的可领取余额 —— 不影响任何人奖金、不增发。",
    "ref.connectFirst": "连接钱包后即可取得你的推荐连结",
    "ref.yourLink": "你的推荐连结",
    "ref.copy": "复制",
    "ref.copied": "已复制 ✓",
    "ref.statCount": "已推荐人数",
    "ref.statEarned": "累积佣金",
    "ref.statRate": "佣金比例",
    "ref.refereeList": "已推荐的玩家",
    "ref.rateValue": "burn 的 {pct}%",
    "ref.yourReferrer": "你的推荐人",
    "ref.none": "未绑定",
    "ref.pendingInvite": "你被这个地址推荐：",
    "ref.confirm": "确认推荐人",
    "ref.confirming": "绑定中…",
    "ref.enterPrompt": "有人推荐你？贴上他的地址（一次性、不可改）",
    "ref.bindBtn": "绑定推荐人",
    "ref.bindSuccess": "✅ 已绑定推荐人",
    "ref.selfError": "不可以推荐自己",
    "ref.invalidAddr": "地址格式不正确",
    "ref.note": "佣金出自每场销毁的 0.3%（burn）中拆出，不影响你或对手的奖金，也不会增发 xToki。",
    "ref.claimHint": "佣金会累积在你的可领取余额，在顶部 navbar「领取」即可。",

    // misc components
    "balance.tooltip": "去水龙头领取更多测试 xToki",
    "net.warnA": "⚠️ xToki 只支援 ",
    "net.warnB": " 测试网，你现在连了别的网络。",
    "net.switching": "切换中…",
    "net.switch": "切换 / 新增",
    "config.bold": "合约地址未设定",
    "config.a": " — 请先部署到 Sepolia，再在 ",
    "config.b": " 填 ",
    "config.c": " /  ",
    "config.d": "，然后重启 ",
    "config.e": "。",

    // pyth 维护 / 故障
    "pyth.down.bold": "Pyth 预言机维护中",
    "pyth.down.body": "暂时取不到 OKB/USD 报价，开盘与接单已暂停。已开始的对战会在恢复后结算；如长时间未结算可作废退款。资金安全。",
    "pyth.down.btn": "🛠️ Pyth 维护中 — 暂停",
  },
  en: {
    "common.loading": "Loading…",
    "common.you": "You",
    "common.connectWallet": "Connect Wallet",

    "lang.zh": "简中",
    "lang.en": "EN",

    "nav.lobby": "Lobby",
    "nav.create": "Create",
    "nav.leaderboard": "Leaderboard",
    "nav.referral": "Referral",
    "nav.claim": "Claim",
    "nav.whitepaper": "Whitepaper",
    "nav.admin": "Treasury",

    "footer.text":
      "x-toki · fully on-chain escrow · uniswap v4 okb/usd oracle · not financial advice, have fun",

    "status.none": "—",
    "status.open": "Open",
    "status.active": "Live",
    "status.settled": "Settled",
    "status.cancelled": "Cancelled",
    "status.voided": "Voided",

    "tab.open": "Pending",
    "tab.active": "Active",
    "tab.all": "All",
    "tab.mine": "Mine",

    "lobby.about.tag": "§ about",
    "lobby.howto.tag": "how to play",

    "lobby.loading": "Loading battles…",
    "lobby.empty": "No battles here yet",
    "lobby.beFirst": "Be the first to open one →",
    "lobby.sort": "Sort",
    "lobby.sort.new": "Newest",
    "lobby.sort.pool": "Biggest Pool",
    "lobby.prev": "Previous",
    "lobby.next": "Next",
    "lobby.create": "＋ Create New Duel",

    "card.duel": "Duel",
    "card.matchStatus": "Match Status",
    "card.entryPrice": "Entry Price",
    "card.prizePool": "Prize Pool",
    "card.waiting": "Waiting…",
    "card.pending": "● Pending",
    "card.join": "Join →",
    "card.countdown": "Settles in",
    "card.refunded": "Refunded",
    "card.refund": "Refund",
    "card.payout": "Payout",
    "card.wins": "Wins",

    "countdown.ready": "Ready ✅",
    "countdown.zero": "0 blocks",
    "countdown.left": "{n} block(s) (~{s}s)",

    "bar.counting": "🔓 Counting down…",
    "bar.remainPrefix": "🔓 ",
    "bar.remainSuffix": " block(s) to settle (~{s}s)",
    "bar.ready": "⏰ Enough blocks — awaiting settlement…",
    "bar.start": "Start",
    "bar.live": "Live",
    "bar.settle": "Settle",
    "bar.pendingStart": "Start price TBD — waiting for an opponent",
    "bar.leads": "leads",
    "bar.wins": "wins",
    "bar.even": "⚖️ Evenly matched",

    "create.connectFirst": "Connect your wallet to open a duel",
    "create.title": "Open a Duel",
    "create.introA": "You are ",
    "create.introPlayerA": "Player A (the maker)",
    "create.introB":
      ". Pick a direction; your opponent automatically takes the opposite. The moment they join, the current OKB/USD is recorded as the start price and a ",
    "create.introBlocks": "100-block (~3 min)",
    "create.introC": " countdown begins.",
    "create.chooseDir": "Which direction do you predict?",
    "create.upHint": "Predict it rises in ~3 min",
    "create.downHint": "Predict it falls in ~3 min",
    "create.stakeLabel": "Stake (xToki, per side)",
    "create.balance": "Balance: {v} xToki",
    "create.winReturn": "If correct ≈ {v} xToki (after 0.3% fee)",
    "create.minStake": "Min stake {v} xToki",
    "create.tooSmall": "Stake must be at least {v} xToki",
    "create.insufficient": "Insufficient balance — mint xToki on the home page first",
    "create.approve": "1️⃣ Approve xToki",
    "create.approving": "Approving…",
    "create.openUp": "⚡ Open (predict UP 📈)",
    "create.openDown": "⚡ Open (predict DOWN 📉)",
    "create.opening": "Opening…",
    "create.titleLabel": "Room title (optional)",
    "create.titlePlaceholder": "e.g. OKB to the moon 🚀",
    "create.descLabel": "Description (optional)",
    "create.descPlaceholder": "Say why you're betting up / down…",

    "battle.notFound": "Battle #{id} not found…",
    "battle.back": "← Back to lobby",
    "battle.subtitle": "Market Price Prediction Match",
    "battle.matchDetails": "Match Details",
    "battle.startPrice": "Start Price",
    "battle.settlePrice": "Settle Price",
    "battle.prizePool": "Prize Pool",
    "battle.wagerPerSide": "Wager per side",
    "battle.prediction": "Prediction: ",
    "battle.waitingOpp": "Waiting for opponent…",
    "battle.leadingNow": "🔥 Leading",
    "battle.failJoin": "Join failed: {e}",
    "battle.failSettle": "Settle failed: {e}",
    "battle.winnerLabel": "Winner:",
    "battle.pendingInfo":
      "⏳ Waiting for an opponent — start price is set on join, then 100 blocks (~3 min)",
    "battle.closedRefund": "{status} (stake refunded, claimable)",
    "battle.result": "Result",
    "battle.calcPayout": "Calculated Payout",
    "battle.refundLabel": "Refund",
    "battle.nothingToClaim": "Nothing to claim",
    "battle.claimReward": "Claim Reward",
    "battle.settledNote": "This duel has settled",
    "battle.insufficientXToki": "Insufficient xToki",
    "battle.join": "Join (predict {side})",
    "battle.joining": "Joining…",
    "battle.cancelOpen": "Cancel & refund",
    "battle.canceling": "Cancelling…",
    "battle.settle": "🔮 Settle",
    "battle.settling": "Settling…",
    "battle.autoSettling": "⏰ Blocks reached — auto-settling…",
    "battle.activeWait": "In progress — settle after expiry",
    "battle.void": "⚠️ Stuck too long — void & refund both",
    "battle.voiding": "Processing…",
    "battle.claimAmt": "Claim {v} xToki",
    "battle.claiming": "Claiming…",
    "battle.footerNote":
      "Start price = OKB/USD when B joins (Pyth oracle). At expiry anyone can settle by reading the oracle (an exact tie extends until decisive); the winner claims.",

    "lb.title": "Leaderboard",
    "lb.subtitle": "Ranked by net profit (winnings − total staked).",
    "lb.empty": "No battles recorded yet",
    "lb.player": "Player",
    "lb.wlt": "W/L/T",
    "lb.winRate": "Win rate",
    "lb.net": "Net (xToki)",

    "faucet.title": "Mint xToki with OKB",
    "faucet.intro": "Mint xToki with OKB via a bonding curve (0.3% to treasury). Once you hold xToki, open or join a battle.",
    "faucet.connectFirst": "Connect your wallet to mint",
    "faucet.yourXToki": "Your xToki",
    "faucet.floor": "Floor (OKB)",
    "faucet.spot": "Spot (OKB)",
    "faucet.curve": "Bonding curve · price rises as supply grows",
    "faucet.mintAmount": "OKB amount",
    "faucet.minting": "Minting…",
    "faucet.getAmt": "⚡ Mint xToki with {v} OKB",
    "faucet.success": "✅ Done! Go open a duel ⚡",

    // mint widget (swap-style)
    "mint.tabMint": "mint",
    "mint.tabBurn": "burn",
    "mint.burnSoon": "coming soon (curve is mint-only; sell on the xToki/OKB pool)",
    "mint.pay": "pay",
    "mint.bal": "bal",
    "mint.max": "max",
    "mint.minting": "minting",
    "mint.for": "for",
    "mint.priceImpact": "price impact",
    "mint.avg": "avg",
    "mint.vsSpot": "vs spot",
    "mint.tradeUni": "trade on uniswap",
    "mint.action": "mint xToki",
    "mint.callsVia": "calls xToki bonding curve (CREATE2)",
    "mint.tabSell": "sell",
    "mint.receive": "sell",
    "mint.sellEst": "you get ≈",
    "mint.beforeSlip": "before slippage",
    "mint.approve": "approve xToki",
    "mint.approving": "approving…",
    "mint.sellAction": "sell xToki",
    "mint.selling": "selling…",
    "mint.insufficient": "insufficient balance",
    "mint.sellThin": "⚠ pool liquidity is thin — big sells slip a lot; test small",
    "mint.sellVia": "sells via v4 pool (0.3% → treasury + 0.3% LP)",
    "mint.sellSuccess": "sold ✓",
    "mint.feeLine": "− 0.3% fee → treasury",

    // economy flow chart
    "econ.title": "Economic model",
    "econ.subtitle": "OKB ⇄ xToki ⇄ duels — three 0.3% fees + deflation, treasury recycles to stabilize price.",
    "econ.mintT": "Mint (OKB → xToki)",
    "econ.mintFee": "0.3% fee → treasury",
    "econ.mintPol": "99.7% OKB → reserve (POL, backs xToki/OKB pool liquidity)",
    "econ.battleT": "OKB/USD prediction",
    "econ.battleWin": "Winner takes the pot (− 0.3%); no ties",
    "econ.battleBurn": "0.3% taken at start: burned (deflation)",
    "econ.battleRef": "With a referrer: 0.06% to referrer + 0.24% burned",
    "econ.swapT": "Secondary trading (xToki/OKB v4 pool)",
    "econ.swapFee": "0.3% per swap → treasury (TokiFeeHook)",
    "econ.flowTo": "fees flow down to treasury ↓",
    "econ.treasuryT": "Treasury",
    "econ.treasuryAcc": "Accumulates OKB: 0.3% mint + 0.3% swap",
    "econ.treasuryOps": "When price drifts from mint price, manual ops: buyback / mint / sell / run campaigns to spur minting — stabilizes price.",
    "econ.burnNote": "Duel burns shrink xToki supply (deflation)",
    "econ.tagTreasury": "Treasury",
    "econ.tagBurn": "Burn",
    "econ.tagRef": "Referrer",
    "econ.tagPol": "Liquidity",

    "admin.title": "🏦 Treasury",
    "admin.intro":
      "Withdraw the Toki contract's native OKB reserve (99.7% of each mint, the POL backing). Only the Toki treasury can withdraw — use it to add LP / stabilize price.",
    "admin.reserveLabel": "Reserve OKB (POL backing)",
    "admin.reserveNote": "99.7% of minted OKB, accrued in the Toki contract",
    "admin.amountLabel": "Amount (OKB, blank = all)",
    "admin.max": "Max",
    "admin.withdrawBtn": "Withdraw {v} OKB to treasury",
    "admin.reserveEmpty": "Reserve is empty",
    "admin.notTreasury": "Only the Toki treasury address can withdraw",
    "admin.connectFirst": "Connect your wallet first",
    "admin.notOwner": "🔒 You are not the contract owner; no access to the treasury.",
    "admin.accrued": "Accrued fees",
    "admin.toTreasury": "Treasury address",
    "admin.withdrawing": "Withdrawing…",
    "admin.empty": "Treasury is empty",
    "admin.withdraw": "🏦 Withdraw {v} xToki",
    "admin.success": "✅ Withdrawn to treasury",

    // claim page
    "claim.title": "Claim Winnings",
    "claim.intro": "Your winnings, cancel / void refunds, and referral commissions all accrue here. Claim it all to your wallet at once.",
    "claim.connectFirst": "Connect your wallet to claim",
    "claim.balanceLabel": "Total claimable",
    "claim.empty": "Nothing to claim",
    "claim.btn": "Claim all {v} xToki",
    "claim.success": "✅ Claimed to your wallet!",
    "claim.note": "All pending balance is claimed at once (the contract settles a single balance, not per-room).",
    "claim.goClaim": "Claim on the Claim page →",

    // referral
    "ref.title": "Referral Rewards",
    "ref.intro":
      "Share your referral link. Whenever a player you referred wins a battle, you earn {pct}% of that battle's 0.3% burn — auto-credited to your claimable balance. Doesn't touch anyone's winnings, mints nothing new.",
    "ref.connectFirst": "Connect your wallet to get your referral link",
    "ref.yourLink": "Your referral link",
    "ref.copy": "Copy",
    "ref.copied": "Copied ✓",
    "ref.statCount": "Referrals",
    "ref.statEarned": "Earned",
    "ref.statRate": "Commission",
    "ref.refereeList": "Referred players",
    "ref.rateValue": "{pct}% of burn",
    "ref.yourReferrer": "Your referrer",
    "ref.none": "Not set",
    "ref.pendingInvite": "You were invited by:",
    "ref.confirm": "Confirm referrer",
    "ref.confirming": "Binding…",
    "ref.enterPrompt": "Referred by someone? Paste their address (one-time, permanent)",
    "ref.bindBtn": "Bind referrer",
    "ref.bindSuccess": "✅ Referrer bound",
    "ref.selfError": "You can't refer yourself",
    "ref.invalidAddr": "Invalid address",
    "ref.note":
      "Commission is carved out of each battle's 0.3% burn — it doesn't reduce your or your opponent's winnings, and mints no new xToki.",
    "ref.claimHint": "Commission accrues to your claimable balance — use Claim in the navbar.",

    "balance.tooltip": "Get more test xToki from the faucet",
    "net.warnA": "⚠️ xToki supports only ",
    "net.warnB": " testnet; you're connected to a different network.",
    "net.switching": "Switching…",
    "net.switch": "Switch / Add Netowrk",
    "config.bold": "Contract address not set",
    "config.a": " — deploy to Sepolia first, then in ",
    "config.b": " fill ",
    "config.c": " / ",
    "config.d": ", then restart ",
    "config.e": ".",

    // pyth maintenance / outage
    "pyth.down.bold": "Pyth oracle under maintenance",
    "pyth.down.body":
      "OKB/USD price is temporarily unavailable, so opening and joining duels are paused. Active duels settle once it recovers; if stuck too long they can be voided & refunded. Funds are safe.",
    "pyth.down.btn": "🛠️ Pyth down — paused",
  },
};

type I18nValue = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const I18nCtx = createContext<I18nValue | null>(null);

function interpolate(s: string, vars?: Record<string, string | number>) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // SSR + 首次 client render 都用 DEFAULT_LOCALE，避免 hydration mismatch；
  // mount 後先讀 localStorage / 瀏覽器語言切換。
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    const stored = (typeof window !== "undefined"
      ? (localStorage.getItem(STORE_KEY) as Locale | null)
      : null);
    const detected: Locale =
      stored ?? (navigator.language?.toLowerCase().startsWith("zh") ? "zh" : "en");
    if (detected !== DEFAULT_LOCALE) setLocaleState(detected);
    document.documentElement.lang = detected === "zh" ? "zh-Hans" : "en";
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORE_KEY, l);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = l === "zh" ? "zh-Hans" : "en";
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const msg = MESSAGES[locale][key] ?? MESSAGES.zh[key] ?? key;
      return interpolate(msg, vars);
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error("useI18n must be used within <I18nProvider>");
  return ctx;
}
