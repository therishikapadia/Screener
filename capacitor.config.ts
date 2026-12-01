import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app is a native shell around the deployed Next.js site: the app needs its
 * API routes (auth cookies, Neon DB, Yahoo Finance), so it can't be a static export.
 * UI changes reach the app as soon as they're deployed to Vercel — no APK rebuild needed.
 * Rebuild the APK only when this file, native plugins, icons, or android/ change.
 */
const config: CapacitorConfig = {
  appId: 'com.screener.app',
  appName: 'Screener',
  // Bundled assets: a redirect shim plus the offline page shown when the site can't load
  webDir: 'capacitor-www',
  server: {
    url: 'https://screener-tracker.vercel.app',
    androidScheme: 'https',
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    // Remote debugging via chrome://inspect only in debug builds
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    SystemBars: {
      // Edge-to-edge with --safe-area-inset-* CSS vars injected into the page
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#22C55E',
    },
  },
};

export default config;
