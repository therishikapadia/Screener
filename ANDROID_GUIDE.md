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
  url: 'http://192.168.1.5:3000',
  cleartext: true
}
```
3. Run `npx cap sync android` and run the app. All edits reflect immediately on your phone!

---

## 3. What We Have Configured
- **Package ID**: `com.screener.app`
- **Native Android Manifest** (`android/app/src/main/AndroidManifest.xml`):
  - `INTERNET`
  - `POST_NOTIFICATIONS` (Android 13+)
  - `VIBRATE`
- **Capacitor Configuration** (`capacitor.config.ts`)
- **Live Search & Price Viewer**: `/api/stocks/search` + `StockSearchModal.tsx`
- **Mobile Segmented Tabs**: Switch between `Holdings`, `Charts`, `Alerts`, and `Manage` without endless scrolling.
