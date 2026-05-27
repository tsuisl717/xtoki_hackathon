/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // 常見 wagmi / walletconnect 依賴喺 server bundle 嘅 noise，externalize 佢哋
    config.externals.push("pino-pretty", "lokijs", "encoding");
    // MetaMask SDK 嘅 React-Native-only optional dep，喺 web 唔需要
    config.resolve.fallback = {
      ...config.resolve.fallback,
      "@react-native-async-storage/async-storage": false,
    };
    return config;
  },
};

export default nextConfig;
