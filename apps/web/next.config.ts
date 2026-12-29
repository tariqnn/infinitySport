import type { NextConfig } from "next";
import fs from "fs";
import path from "path";

interface WebpackConfigWithResolve {
  resolve: { alias?: Record<string, string> };
}

// Used only when a file is not found in `public`. See copy-public.js.
const publicDir = path.join(__dirname, "public");
const publicFiles = fs.existsSync(publicDir)
  ? fs.readdirSync(publicDir, { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name)
  : [];

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    externalDir: true,
    // Pages that were already loaded open at once for a few minutes.
    staleTimes: { dynamic: 180, static: 300 },
  },
  transpilePackages: ['@infinity/types', '@infinity/mock-api'],
  webpack: (config: unknown) => {
    const c = config as WebpackConfigWithResolve;
    c.resolve.alias = {
      ...c.resolve.alias,
      '@infinity/types': path.resolve(__dirname, '../../packages/types/src'),
    };
    return config;
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com'
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/dklxgm9gl/**'
      }
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 2678400, // 31 days: a changed photo gets a new address
  },
  compress: true,
  poweredByHeader: false,
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },
  rewrites: async () => ({
    beforeFiles: [],
    afterFiles: [],
    fallback: publicFiles.map((name) => ({ source: `/${name}`, destination: `/_next/static/public-files/${name}` })),
  }),
  headers: async () => {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin'
          }
        ],
      },
      {
        source: '/:path*\\.(jpg|jpeg|png|gif|webp|avif|ico|svg)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/:path*\\.(mp4|webm|mov|avi)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
          {
            key: 'Accept-Ranges',
            value: 'bytes',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
