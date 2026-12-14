import type { NextConfig } from 'next';
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['firebase-admin'],
  // The local launcher is used through both localhost and the loopback IP.
  allowedDevOrigins: ['127.0.0.1'],
  output: 'standalone',
};
export default config;
