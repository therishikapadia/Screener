'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Fingerprint, LogOut } from 'lucide-react';
import { Logo } from '../Logo';
import { Button } from './ui';
import { biometricAuthenticate, isAppLockEnabled, onAppStateChange } from '../../lib/native';

/** Re-lock if the app was in the background longer than this */
const RELOCK_AFTER_MS = 30_000;

/**
 * Full-screen lock shown on launch (and after returning from background) when the user
 * has turned on fingerprint unlock. Only active inside the native app.
 */
export function AppLock({ onLogout }: { onLogout: () => void }) {
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hiddenAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    setBusy(true);
    setError(null);
    const res = await biometricAuthenticate('Confirm it’s you to view your portfolio');
    setBusy(false);
    if (res.success) setLocked(false);
    else if (res.error && !['user_cancel', 'negative_button', 'canceled'].includes(res.error)) {
      setError(res.error === 'lockout' ? 'Too many attempts. Try again in 30 seconds.' : 'Couldn’t verify. Try again.');
    }
  }, []);

  useEffect(() => {
    if (!isAppLockEnabled()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lock must engage before first paint of data
    setLocked(true);
    unlock();
  }, [unlock]);

  useEffect(
    () =>
      onAppStateChange((backgrounded) => {
        if (!isAppLockEnabled()) return;
        if (backgrounded) {
          hiddenAt.current = Date.now();
        } else if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_AFTER_MS) {
          hiddenAt.current = null;
          setLocked(true);
          unlock();
        }
      }),
    [unlock],
  );

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[var(--app-bg)] text-[var(--text-1)] flex flex-col items-center justify-center px-8 pt-[var(--sat)] pb-[calc(var(--sab)+24px)]">
      <Logo size={72} className="rounded-[20px]" />
      <h1 className="text-xl font-semibold mt-6">Screener is locked</h1>
      <p className="text-[15px] text-[var(--text-2)] mt-1 text-center">Use your fingerprint or screen lock to continue.</p>
      {error && <p className="text-sm text-[var(--loss)] mt-4">{error}</p>}
      <Button className="mt-8 w-full max-w-xs" onClick={unlock} disabled={busy}>
        <Fingerprint className="w-5 h-5" /> Unlock
      </Button>
      <button type="button" onClick={onLogout} className="mt-4 h-11 px-4 inline-flex items-center gap-2 text-sm text-[var(--text-2)]">
        <LogOut className="w-4 h-4" /> Log out instead
      </button>
    </div>
  );
}
