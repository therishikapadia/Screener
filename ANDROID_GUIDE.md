# Android App & Notifications Guide (Capacitor)

The Screener project now has a complete native **Android** application integration powered by **Capacitor 8** and `@capacitor/local-notifications`.

---

## 1. How Notifications Work in the Android App

When running inside the native Android app:
1. **Permission Request**: The app automatically requests Android 13+ `POST_NOTIFICATIONS` runtime permission on launch and when user logs in (`requestNotificationPermission()`).
2. **Native System Tray Alerts**: 
   - When a price alert triggers (e.g. `RELIANCE above ₹1300`), the app triggers `@capacitor/local-notifications`.
   - The notification appears in the **Android status bar / notification shade** with vibration, sound, app icon, and ticker message.
   - When Market Anomaly Alerts trigger (e.g. `VOLUME_SPIKE` 2.5x normal or intraday swings > 3%), a system alert notification is automatically pushed.
3. **Cross-Platform**: When viewed in Google Chrome / browser, it automatically uses the Web Notifications API.

---

## 2. Opening and Running the Android App

### Option A: Open in Android Studio
The complete Android project is generated in `android/`.
```bash
npx cap open android
```
- Android Studio will launch and index Gradle.
- Click the green **Run (Play)** button or select your connected Android phone / emulator.

### Option B: Run Directly from Command Line
If you have an Android device connected via USB or an emulator running (`adb devices`):
```bash
npx cap run android
```

### Option C: Live Reload (Hot Reloading while Developing)
To connect the Android WebView to your local machine server while developing:
1. Find your computer's local IP (e.g., `192.168.1.5`).
2. Update `capacitor.config.ts`:
```ts
server: {
  url: 'http://192.168.1.5:3000',  // dev only — never ship cleartext
  cleartext: true
}
```
3. Run `npx cap sync android` and run the app. All edits reflect immediately on your phone!

### Option D: Production APK (points at Vercel)
The app is a native shell around the deployed site (`server.url` in `capacitor.config.ts`).
The site needs its API routes (auth cookies, Neon, Yahoo Finance), so it can't be bundled as a static export.

**What this means:**
- **UI/code changes ship by deploying to Vercel**: installed apps pick them up on next launch. No APK rebuild is needed.
- **Rebuild the APK only** when `capacitor.config.ts`, native plugins, icons or anything in `android/` change.
- If the site can't load (offline), the app shows the bundled `capacitor-www/offline.html` page with a retry button.

**Requirements:** JDK 21 (`brew install openjdk@21`). Capacitor 8 requires it, and some plugins also request a JDK 17 toolchain (`openjdk@17`).

```bash
npm run apk          # cap sync + gradle assembleDebug → ./Screener.apk
```
Set `JDK21_HOME` / `JDK17_HOME` if your JDKs aren't the Homebrew ones (see `scripts/build-apk.sh`).

> Don't commit `Screener.apk`: it's a 12 MB binary that bloats git history. Attach it to a GitHub Release instead.

### Releasing to the Play Store
`assembleDebug` produces a debug-signed APK, which is fine for sideloading but not for the Play Store. For a release:
1. Create an upload keystore once and keep it outside the repo (`keytool -genkey -v -keystore screener-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`).
2. Build a signed bundle: `npx cap build android --androidreleasetype AAB --keystorepath <path> --keystorealias upload` (passwords via `--keystorepass` / `--keystorealiaspass` or env).
3. Bump `versionCode` / `versionName` in `android/app/build.gradle` for every upload.

---

## 3. What We Have Configured
- **Package ID**: `com.screener.app`
- **Native Android Manifest** (`android/app/src/main/AndroidManifest.xml`): `INTERNET`, `POST_NOTIFICATIONS` (Android 13+), `VIBRATE`
- **Edge-to-edge**: `viewport-fit=cover` + Capacitor `SystemBars` (`insetsHandling: 'css'`); the UI pads with `--safe-area-inset-*`
- **Hardware back button** (`@capacitor/app`, `src/lib/native.ts`): closes the open sheet or sub-page, then returns to Holdings, then minimises the app
- **Status bar icons** follow the in-app light/dark theme
- **Notification icon**: `res/drawable/ic_stat_notify.xml` (monochrome, as Android requires)
- **Notification de-duplication**: each signal notifies once per day, including across app restarts
- **Quotes refresh** automatically when the app returns to the foreground; pull down on any tab to refresh manually
- **Home-screen widget** (`PnlWidgetProvider.java`, `WidgetBridgePlugin.java`): today's P&L across all portfolios. The app pushes fresh numbers whenever prices load, and logging out clears it. The widget never fetches by itself, so it shows the last sync time.
- **App lock** (`BiometricAuthPlugin.java`, `src/components/mobile/AppLock.tsx`): More → Settings → App lock. Unlocks with fingerprint, face or the device PIN/pattern, and locks again after 30s in the background. The setting is per device.
- **App icon**: generated from `branding/logo.svg` (see `branding/README.md`). It's an adaptive vector icon with an Android 13 themed (monochrome) layer, plus legacy PNGs and splash images.
