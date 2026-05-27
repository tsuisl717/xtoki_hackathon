// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title  OkbPriceOracle — 簡單 push oracle，由 updater（settler bot）餵 Pyth Hermes OKB/USD 價
/// @notice X Layer 鏈上冇 Pyth 合約，所以用 push 模式：bot 攞 Pyth Hermes OKB/USD（off-chain）→ `setPrice`。
///         battle join / settle 直接讀 `priceNoOlderThan`。半信任（updater 餵價），testnet / demo 用。
/// @dev    價用 1e8 精度（同 Pyth：expo -8，1e8 = $1）。
contract OkbPriceOracle {
    /// @notice 唯一可以餵價嘅地址（settler bot）
    address public immutable updater;
    /// @notice 最新 OKB/USD（1e8）
    int256 public latestPrice;
    /// @notice 上次餵價時間
    uint64 public updatedAt;

    error NotUpdater();
    error StalePrice();
    error BadPrice();

    event PriceUpdated(int256 price, uint64 at);

    constructor(address _updater) {
        updater = _updater;
    }

    /// @notice settler bot 餵 Pyth Hermes OKB/USD（1e8）。
    function setPrice(int256 price) external {
        if (msg.sender != updater) revert NotUpdater();
        if (price <= 0) revert BadPrice();
        latestPrice = price;
        updatedAt = uint64(block.timestamp);
        emit PriceUpdated(price, updatedAt);
    }

    /// @notice 讀最新價，要求唔舊過 maxAge 秒（防 stale；冇餵價就 revert）。
    function priceNoOlderThan(uint64 maxAge) external view returns (int256) {
        if (latestPrice <= 0 || block.timestamp - updatedAt > maxAge) revert StalePrice();
        return latestPrice;
    }
}
