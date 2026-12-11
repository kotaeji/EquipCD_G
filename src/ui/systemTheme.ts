import { useEffect, useState } from 'react';

const QUERY = '(prefers-color-scheme: dark)';

/** OS dark scheme. Missing or blocked matchMedia reads as light. */
export function systemPrefersDark(): boolean {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia(QUERY).matches;
  } catch {
    return false;
  }
}

/** Follows the OS scheme, including a change while the app is open. */
export function useSystemDark(): boolean {
  const [dark, setDark] = useState(systemPrefersDark);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    let mq: MediaQueryList;
    try { mq = window.matchMedia(QUERY); } catch { return; }
    const apply = () => setDark(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  return dark;
}
