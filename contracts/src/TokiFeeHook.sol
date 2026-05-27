// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {BaseHookFee} from "@openzeppelin/uniswap-hooks/src/fee/BaseHookFee.sol";
import {BaseHook} from "@openzeppelin/uniswap-hooks/src/base/BaseHook.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

/// @title  TokiFeeHook — TOKI/OKB pool 嘅 0.3% 交易手續費 → 金庫
/// @notice 掛喺 TOKI/OKB 二級交易池。每次 swap 由 OZ BaseHookFee 抽 0.3% output 做 hook fee
///         （以 PoolManager 嘅 ERC-6909 claims 形式持有，慳 gas）。任何人可呼叫 `handleHookFees`
///         將累積 fee 轉去 treasury（金庫），金庫自行 redeem 做真 token。
/// @dev    同 Toki.mint 嘅 0.3% mint fee 一齊，構成「mint + 二級交易」都收 0.3% 入金庫。
///         Battle 結算嘅 0.3% 係 burn（通縮），唔入金庫，兩者唔同。
contract TokiFeeHook is BaseHookFee {
    using CurrencyLibrary for Currency;

    /// @notice 交易手續費 0.3%（hundredths of bip，1e6 = 100%）
    uint24 public constant TRADE_FEE = 3000;
    /// @notice 手續費收款（金庫）
    address public immutable treasury;

    constructor(IPoolManager _poolManager, address _treasury) BaseHook(_poolManager) {
        treasury = _treasury;
    }

    /// @inheritdoc BaseHookFee
    function _getHookFee(address, PoolKey calldata, SwapParams calldata, BalanceDelta, bytes calldata)
        internal
        pure
        override
        returns (uint24)
    {
        return TRADE_FEE;
    }

    /// @notice 將累積嘅 hook fee（ERC-6909 claims）轉去金庫，金庫自行 redeem。
    function handleHookFees(Currency[] memory currencies) public override {
        for (uint256 i; i < currencies.length; ++i) {
            uint256 id = currencies[i].toId();
            uint256 bal = poolManager.balanceOf(address(this), id);
            if (bal > 0) poolManager.transfer(treasury, id, bal);
        }
    }
}
