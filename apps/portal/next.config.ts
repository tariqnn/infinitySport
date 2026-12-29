import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

const portalDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(portalDir, "..", "..");
loadEnvConfig(repoRoot);

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: repoRoot,
  // Keep builds on a fresh path to avoid OneDrive's stale symlink/diagnostics lock.
  distDir: process.env.PORTAL_BUILD_DIR || ".next-portal-cinematic-v20",
  transpilePackages: ["@infinity/ui", "@infinity/types", "@infinity/mock-api"],
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com'
      }
    ]
  },
  // These early pages only ever held sample records, so send old links to the real ones.
  async redirects() {
    return [
      { source: '/calendar', destination: '/bookings', permanent: false },
      { source: '/directory', destination: '/users', permanent: false },
      { source: '/settings', destination: '/users', permanent: false },
      { source: '/docs', destination: '/', permanent: false },
      { source: '/news', destination: '/', permanent: false },
    ];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
      ],
    }];
  },
};

export default nextConfig;
