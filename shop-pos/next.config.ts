import type { NextConfig } from 'next';
const config: NextConfig = {
  reactStrictMode: true,
  ...(process.env.SHOP_LOCAL_BUILD === 'true'
    ? { output: 'standalone' as const, images: { unoptimized: true } }
    : {}),
  poweredByHeader: false,
  // The local launcher is used through both localhost and the loopback IP.
  allowedDevOrigins: ['127.0.0.1'],
};
export default config;
