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
Point the app at your dev server instead of the bundled UI:
1. Find your computer's local IP (e.g. `192.168.1.5`) and run `npm run dev`.
2. `CAP_SERVER_URL=http://192.168.1.5:3000 npx cap sync android`, then run the app. Edits show up on your phone immediately.
3. Run `npm run apk` (or a plain `npx cap sync android`) afterwards to go back to the bundled UI. Never ship a build with `CAP_SERVER_URL` set.

### Option D: Production APK (UI bundled in the app)
The screens are **bundled inside the APK**. `npm run apk` statically exports the Next.js UI (`BUILD_TARGET=capacitor`, output in `out/`) and Capacitor packages it.
The app still gets its data from the deployed API on Vercel (`https://screener-tracker.vercel.app/api/...`). Requests go out through `CapacitorHttp`, so there's no CORS and the login cookie lives in the native cookie jar.

**What this means:**
- **UI changes need a new APK.** Deploying to Vercel does not change the installed app's screens.
- **API changes reach installed apps on deploy.** Keep `/api` responses backwards compatible with APKs already out there.
- **The app opens without internet.** If the API is unreachable it shows a "You're offline" screen with a retry button.
- **Live reload while developing:** `CAP_SERVER_URL=http://<your-ip>:3000 npx cap sync android`, then run `npm run dev`.

**Requirements:** JDK 21 (`brew install openjdk@21`). Capacitor 8 requires it, and some plugins also request a JDK 17 toolchain (`openjdk@17`).

```bash
npm run apk          # static export → cap sync → gradle assembleDebug → ./Screener.apk
```
Set `JDK21_HOME` / `JDK17_HOME` if your JDKs aren't the Homebrew ones, and `API_ORIGIN` to point the app at a different backend (see `scripts/build-apk.sh`).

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
