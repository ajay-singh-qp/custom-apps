import os from 'node:os';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

function getLanDevOrigins() {
  const origins = new Set([
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '*.localhost',
    '*.local',
    '10.*.*.*',
    '172.*.*.*',
    '192.168.*.*',
    os.hostname().toLowerCase(),
  ]);

  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal && iface.address) {
        origins.add(iface.address);
      }
    }
  }

  return Array.from(origins);
}

/** @type {(phase: string) => import('next').NextConfig} */
export default function nextConfig(phase) {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    ...(isDev ? {} : { output: 'standalone' }),
    distDir: isDev ? '.next-dev' : '.next',
    ...(isDev ? { allowedDevOrigins: getLanDevOrigins() } : {}),
    reactStrictMode: true,
    poweredByHeader: false,
    async headers() {
      const baseHeaders = [
        {
          key: 'X-Content-Type-Options',
          value: 'nosniff',
        },
        {
          key: 'X-Frame-Options',
          value: 'SAMEORIGIN', // Allows embedding within QuestionPro portal iframes
        },
        {
          key: 'X-XSS-Protection',
          value: '1; mode=block',
        },
        {
          key: 'Referrer-Policy',
          value: 'strict-origin-when-cross-origin',
        },
        {
          key: 'Permissions-Policy',
          value: 'camera=(), microphone=(), geolocation=()',
        },
      ];

      // Only send HSTS when explicitly serving HTTPS; LAN HTTP servers must not advertise HSTS.
      if (!isDev && process.env.FORCE_HSTS === 'true') {
        baseHeaders.unshift({
          key: 'Strict-Transport-Security',
          value: 'max-age=31536000; includeSubDomains; preload',
        });
      }

      return [
        {
          source: '/:path*',
          headers: baseHeaders,
        },
      ];
    },
  };
}
