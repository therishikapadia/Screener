'use client';

import { useEffect, useRef } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';

/**
 * A LIFO stack of "close me" handlers. Open sheets and sub-pages push a handler,
 * and the Android hardware back button pops the topmost one instead of exiting the app.
 */
const backStack: Array<() => void> = [];

export function useBackHandler(active: boolean, onBack: () => void) {
  const handlerRef = useRef(onBack);
  useEffect(() => {
    handlerRef.current = onBack;
  });

  useEffect(() => {
    if (!active) return;
    const entry = () => handlerRef.current();
    backStack.push(entry);
    return () => {
      const idx = backStack.lastIndexOf(entry);
      if (idx !== -1) backStack.splice(idx, 1);
    };
  }, [active]);
}

/**
 * Registers the native back-button listener once. `onRootBack` runs when no sheet is open
 * (e.g. return to the home tab); return false from it to let the app minimise.
 */
export function useNativeBackButton(onRootBack: () => boolean) {
  const rootRef = useRef(onRootBack);
  useEffect(() => {
    rootRef.current = onRootBack;
  });

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = App.addListener('backButton', () => {
      const top = backStack[backStack.length - 1];
      if (top) {
        top();
        return;
      }
      if (!rootRef.current()) {
        App.minimizeApp();
      }
    });
    return () => {
      sub.then((s) => s.remove());
    };
  }, []);
}

/** Keeps the Android status/navigation bar icon colour readable for the active theme. */
export function syncSystemBars(theme: 'dark' | 'light') {
  if (!Capacitor.isNativePlatform()) return;
  SystemBars.setStyle({
    style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
  }).catch(() => {});
}

/** Pauses work (e.g. polling) while the app is backgrounded; resumes on return. */
export function onAppResume(cb: () => void): () => void {
  if (Capacitor.isNativePlatform()) {
    const sub = App.addListener('resume', cb);
    return () => {
      sub.then((s) => s.remove());
    };
  }
  const handler = () => {
    if (document.visibilityState === 'visible') cb();
  };
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}

/* ---------- Home-screen widget (native: WidgetBridgePlugin.java) ---------- */

export interface WidgetSummary {
  value: number;
  todayPl: number;
  todayPct: number;
  totalPl: number;
  totalPct: number;
  portfolio: string;
  updatedAt: number;
}

interface WidgetBridgePlugin {
  update(options: WidgetSummary): Promise<void>;
  clear(): Promise<void>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');
const canUseNative = (plugin: string) => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable(plugin);

let lastWidgetPayload = '';
export function updateWidget(summary: WidgetSummary) {
  if (!canUseNative('WidgetBridge')) return;
  // Skip redundant writes (only the timestamp changed and values are identical)
  const key = JSON.stringify({ ...summary, updatedAt: 0, value: Math.round(summary.value), todayPl: Math.round(summary.todayPl) });
  if (key === lastWidgetPayload) return;
  lastWidgetPayload = key;
  WidgetBridge.update(summary).catch(() => {});
}

export function clearWidget() {
  lastWidgetPayload = '';
  if (!canUseNative('WidgetBridge')) return;
  WidgetBridge.clear().catch(() => {});
}

/* ---------- Biometric unlock (native: BiometricAuthPlugin.java) ---------- */

interface BiometricAuthPlugin {
  isAvailable(): Promise<{ available: boolean; reason?: string }>;
  authenticate(options?: { title?: string; subtitle?: string }): Promise<{ success: boolean; error?: string; code?: number }>;
}

const BiometricAuth = registerPlugin<BiometricAuthPlugin>('BiometricAuth');

export async function biometricAvailable(): Promise<{ available: boolean; reason?: string }> {
  if (!canUseNative('BiometricAuth')) return { available: false, reason: 'unsupported' };
  try {
    return await BiometricAuth.isAvailable();
  } catch {
    return { available: false, reason: 'unavailable' };
  }
}

export async function biometricAuthenticate(subtitle?: string): Promise<{ success: boolean; error?: string }> {
  if (!canUseNative('BiometricAuth')) return { success: false, error: 'unsupported' };
  try {
    return await BiometricAuth.authenticate({ title: 'Unlock Screener', subtitle });
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

/* ---------- App lock preference (per device) ---------- */

const LOCK_KEY = 'screener_app_lock';
export const isAppLockEnabled = () => {
  try {
    return localStorage.getItem(LOCK_KEY) === '1';
  } catch {
    return false;
  }
};
export const setAppLockEnabled = (on: boolean) => {
  try {
    if (on) localStorage.setItem(LOCK_KEY, '1');
    else localStorage.removeItem(LOCK_KEY);
  } catch {}
};

/** Called with `true` when the app goes to background, `false` when it returns */
export function onAppStateChange(cb: (backgrounded: boolean) => void): () => void {
  if (Capacitor.isNativePlatform()) {
    const sub = App.addListener('appStateChange', ({ isActive }) => cb(!isActive));
    return () => {
      sub.then((s) => s.remove());
    };
  }
  const handler = () => cb(document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}
