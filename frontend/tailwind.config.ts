import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        xtoki: {
          bg: "#0a0a0a", // 平面純黑終端機背景
          card: "#0d0d0d", // 面板（同 bg 幾乎一樣，淨靠邊框分隔）
          border: "#2a2a2e", // 灰 hairline 邊框（參考圖較明顯）
          up: "#2dd4bf", // A / UP — teal-emerald（語意：贏 / 升，保留）
          down: "#f43f5e", // B / DOWN — rose-red（語意：輸 / 跌，保留）
          accent: "#cbd5e1", // 主色 — chrome 銀 / 白金（配合 xToki 金屬 logo）
          accent2: "#818cf8", // 次色 — 冷靛藍（chrome 配冷藍，襯銀）
          dim: "#6b7280", // 標籤灰
        },
      },
      fontFamily: {
        // UI / 正文：Space Grotesk（科技 grotesque）；中文 fallback 系統字
        sans: [
          '"Space Grotesk"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        // 數字 / 價格 / 地址：JetBrains Mono（等寬對齊）
        mono: ['"JetBrains Mono"', "ui-monospace", "Menlo", "Consolas", "monospace"],
      },
      keyframes: {
        pulseGlow: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
        wave: {
          "0%": { backgroundPosition: "0 0" },
          "100%": { backgroundPosition: "40px 0" },
        },
      },
      animation: {
        pulseGlow: "pulseGlow 1.5s ease-in-out infinite",
        wave: "wave 1.6s linear infinite",
        waveFast: "wave 0.7s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
