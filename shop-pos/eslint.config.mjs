import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'release/**',
    '.windows-cache/**',
    'next-env.d.ts',
    'coverage/**',
    'firebase-debug.log',
    'firestore-debug.log',
  ]),
]);
