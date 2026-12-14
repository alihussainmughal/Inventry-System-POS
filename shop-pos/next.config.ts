import type { NextConfig } from 'next';
const proxyEmulators = process.env.NEXT_PUBLIC_EMULATOR_PROXY === 'true';
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['firebase-admin'],
  // The local launcher is used through both localhost and the loopback IP.
  allowedDevOrigins: ['127.0.0.1'],
  output: 'standalone',
  async rewrites() {
    if (!proxyEmulators) return [];
    // The browser stays on the site port. The server reaches the emulators on this machine.
    return {
      beforeFiles: [
        {
          source: '/identitytoolkit.googleapis.com/:path*',
          destination: 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/:path*',
        },
        {
          source: '/securetoken.googleapis.com/:path*',
          destination: 'http://127.0.0.1:9099/securetoken.googleapis.com/:path*',
        },
        {
          source: '/www.googleapis.com/:path*',
          destination: 'http://127.0.0.1:9099/www.googleapis.com/:path*',
        },
        {
          source: '/emulator/:path*',
          destination: 'http://127.0.0.1:9099/emulator/:path*',
        },
        {
          source: '/google.firestore.v1.Firestore/:path*',
          destination: 'http://127.0.0.1:8080/google.firestore.v1.Firestore/:path*',
        },
        {
          source: '/v1/:path*',
          destination: 'http://127.0.0.1:8080/v1/:path*',
        },
      ],
    };
  },
};
export default config;
