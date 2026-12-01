import type { NextConfig } from "next";

/**
 * Two build targets:
 * - Web (default): the full app incl. /api route handlers, deployed to Vercel.
 * - Capacitor (BUILD_TARGET=capacitor): a static export of the UI into ./out, bundled into
 *   the Android APK. Route handlers (route.ts) are excluded via pageExtensions; the app calls
 *   the deployed API instead (see src/lib/api-origin.ts).
 */
const isAppBuild = process.env.BUILD_TARGET === "capacitor";

const nextConfig: NextConfig = isAppBuild
  ? {
      output: "export",
      pageExtensions: ["tsx"],
      images: { unoptimized: true },
    }
  : {};

export default nextConfig;
