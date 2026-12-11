// Korean / English switch for the screen text. Same rule as Software Genome:
// the key is the Korean text itself. `t('홈')` gives "Home" in English and the Korean text when the dictionary
// has no entry. Scope: the shell (title bar, sidebar, top bar), sign-in, and the server pages (status, workspace
// settings, admin settings, feedback). The design steps 1–6 stay in Korean for now.
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { detectStorage } from '../storage/localStore';
import { EN } from './i18n-en';

export type Lang = 'ko' | 'en';
export const LANG_KEY = 'ecd.v1.lang';

// The language of this page. Module-level so plain functions (error wording, notices) can translate too.
// The provider keeps it in step with React state; components that show text read the context and re-render.
let current: Lang = 'ko';

export function currentLang(): Lang { return current; }

/** `{name}` in the text is replaced from `vars`. A missing English entry falls back to the Korean text. */
export function t(ko: string, vars?: Record<string, string | number>): string {
  const text = current === 'en' ? (EN[ko] ?? ko) : ko;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole));
}

function readLang(): Lang {
  try { return detectStorage().kv?.getItem(LANG_KEY) === 'en' ? 'en' : 'ko'; } catch { return 'ko'; }
}

interface LangState { lang: Lang; setLang: (lang: Lang) => void; t: typeof t }
const LangContext = createContext<LangState>({ lang: 'ko', setLang: () => {}, t });

/** Holds the chosen language for the whole page. It is kept in this browser, so the sign-in page has it too. */
export function LangProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => { current = initial ?? readLang(); return current; });
  current = lang;
  const setLang = useCallback((next: Lang) => {
    current = next;
    try { detectStorage().kv?.setItem(LANG_KEY, next); } catch { /* the choice still holds for this page */ }
    setLangState(next);
  }, []);
  useEffect(() => { if (typeof document !== 'undefined') document.documentElement.lang = lang; }, [lang]);
  useEffect(() => () => { current = 'ko'; }, []);
  const value = useMemo<LangState>(() => ({ lang, setLang, t }), [lang, setLang]);
  return createElement(LangContext.Provider, { value }, children);
}

/** Subscribe to the language. Call it in any component that shows translated text so it re-renders on a switch. */
export function useLang(): LangState {
  return useContext(LangContext);
}
