import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

const portalDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(portalDir, "..", "..");
loadEnvConfig(repoRoot);

const nextConfig: NextConfig = {
  // Keep builds on a fresh path to avoid OneDrive's stale symlink/diagnostics lock.
  distDir: process.env.PORTAL_BUILD_DIR || ".next-portal-cinematic-v20",
  transpilePackages: ["@infinity/ui", "@infinity/types", "@infinity/mock-api"],
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com'
      }
    ]
  },
};

export default nextConfig;
