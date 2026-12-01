import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The UI is bundled into the APK: `npm run apk` statically exports the Next.js app
 * (BUILD_TARGET=capacitor) into ./out and Capacitor packages it. Data comes from the deployed
 * API on Vercel (NEXT_PUBLIC_API_ORIGIN), called through CapacitorHttp.
 *
 * Consequences:
 * - UI changes reach the app only with a new APK; API changes reach it on Vercel deploy,
 *   so keep /api responses backwards compatible with APKs already installed.
 * - For live reload during development, set CAP_SERVER_URL (e.g. http://192.168.1.5:3000)
 *   before `npx cap sync android`.
 */
const devServer = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: 'com.screener.app',
  appName: 'Screener',
  webDir: 'out',
  server: {
    androidScheme: 'https',
    ...(devServer ? { url: devServer, cleartext: devServer.startsWith('http:') } : {}),
  },
  android: {
    allowMixedContent: false,
    // Remote debugging via chrome://inspect only in debug builds
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    // Send fetch/XHR through native HTTP: lets the bundled app call the Vercel API without
    // CORS, with the session cookie kept in the native cookie jar
    CapacitorHttp: { enabled: true },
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
