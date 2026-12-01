'use client';

/**
 * In the bundled Android app the UI is served from https://localhost, so relative `/api/...`
 * calls must be sent to the deployed backend instead. NEXT_PUBLIC_API_ORIGIN is only set for
 * the Capacitor build (scripts/build-apk.sh); the website keeps same-origin relative calls.
 *
 * Requests leave the WebView through CapacitorHttp (enabled in capacitor.config.ts), so they
 * go out natively: no CORS, and the httpOnly session cookie is stored by the native cookie jar.
 */
export const API_ORIGIN = (process.env.NEXT_PUBLIC_API_ORIGIN || '').replace(/\/$/, '');

let installed = false;

export function installApiOrigin() {
  if (installed || !API_ORIGIN || typeof window === 'undefined') return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return original(API_ORIGIN + input, init);
    }
    return original(input, init);
  };
}

installApiOrigin();
