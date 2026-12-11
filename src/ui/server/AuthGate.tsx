// Sign-in gate. Standalone (file, static host, dev server without the API): children render at once.
// Served by the Aurora CD server: first admin → sign in / sign up → children.
// Layout follows Software Genome: title bar with the app identity, a picture panel, and a card.
import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { ServerKV } from '../../storage/serverStore';
import { APP_VERSION, PRODUCT_NAME } from '../../model/types';
import { BrandMark } from '../BrandMark';
import { useSystemDark } from '../systemTheme';
import { color, shellVars, tokenCssVars } from '../tokens';
import {
  api, errorText, fetchServerInfo, openServerStore, ServerSessionContext, STANDALONE,
  type ServerInfo, type ServerSession, type ServerUser,
} from './session';
import './auth.css';
import '../shell-menus.css';
import { LangButton } from '../LangButton';
import { t, useLang } from '../i18n';

type Phase = 'checking' | 'standalone' | 'ready';
type Screen = 'login' | 'signup';

export function AuthGate({ children, probe = fetchServerInfo, openStore = openServerStore }: {
  children: ReactNode;
  probe?: () => Promise<ServerInfo | null>;
  openStore?: () => Promise<ServerKV | null>;
}) {
  useLang(); // the cards below are created here, so this component must re-render on a language switch
  const [phase, setPhase] = useState<Phase>('checking');
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [screen, setScreen] = useState<Screen>('login');
  const [notice, setNotice] = useState('');
  /** Storage of the signed-in account. `undefined` while it loads; `null` when the server did not give one. */
  const [store, setStore] = useState<{ userId: number; kv: ServerKV | null } | undefined>(undefined);

  const load = useCallback(async () => {
    const next = await probe();
    setInfo(next);
    setPhase(next ? 'ready' : 'standalone');
  }, [probe]);
  useEffect(() => { void load(); }, [load]);

  const setUser = useCallback((user: ServerUser | null) => {
    setInfo((cur) => (cur ? { ...cur, user, setupNeeded: false } : cur));
  }, []);

  const signedIn = info?.authOn ? info.user : null;
  useEffect(() => {
    if (!signedIn) { setStore(undefined); return; }
    let alive = true;
    setStore(undefined);
    void openStore().then((kv) => { if (alive) setStore({ userId: signedIn.id, kv }); });
    return () => { alive = false; };
  }, [signedIn?.id, openStore]); // eslint-disable-line react-hooks/exhaustive-deps

  const session = useMemo<ServerSession>(() => {
    if (!info) return STANDALONE;
    return {
      user: info.authOn ? info.user : null,
      server: true,
      store: signedIn && store?.userId === signedIn.id ? store.kv : null,
      logout: async () => { await api('/api/logout', {}); setNotice(''); setScreen('login'); setUser(null); },
      refresh: load,
    };
  }, [info, load, setUser, signedIn, store]);

  if (phase === 'checking') return <div className="auth-wait" role="status" aria-live="polite">{t('불러오는 중…')}</div>;
  if (signedIn && store?.userId !== signedIn.id) return <div className="auth-wait" role="status" aria-live="polite">{t('불러오는 중…')}</div>;
  if (phase === 'standalone' || !info || !info.authOn || info.user) {
    // The key remounts the app for each account, so one account's open tabs never show under another.
    return <ServerSessionContext.Provider value={session}><Fragment key={signedIn ? `user-${signedIn.id}` : 'standalone'}>{children}</Fragment></ServerSessionContext.Provider>;
  }
  if (info.setupNeeded) return <AuthPage><SetupCard onDone={setUser} /></AuthPage>;
  if (screen === 'signup' && info.signupMode !== 'closed') {
    return <AuthPage><SignupCard mode={info.signupMode}
      onBack={() => setScreen('login')}
      onDone={(status) => { setNotice(status === 'active' ? t('가입했습니다. 로그인하세요.') : t('가입 신청을 보냈습니다. 관리자가 승인하면 로그인할 수 있습니다.')); setScreen('login'); }} /></AuthPage>;
  }
  return <AuthPage><LoginCard notice={notice} canSignup={info.signupMode !== 'closed'} onSignup={() => { setNotice(''); setScreen('signup'); }} onDone={setUser} /></AuthPage>;
}

function AuthPage({ children }: { children: ReactNode }) {
  useLang();
  const dark = useSystemDark();
  const mode = dark ? 'dark' : 'light';
  const style = {
    ...tokenCssVars(mode),
    ...Object.fromEntries(Object.entries(shellVars(mode)).map(([k, v]) => [`--${k}`, v])),
    '--auth-hero-bg': color('dark', 'bg/titlebar'),
    '--auth-hero-fg': color('dark', 'text/primary'),
    '--auth-hero-muted': color('dark', 'text/secondary'),
  } as React.CSSProperties;
  return (
    <div className="auth-page" data-appearance={mode} style={style}>
      <header className="auth-titlebar">
        <span className="brand" aria-label={`${PRODUCT_NAME} ${APP_VERSION}`}>
          <BrandMark />
          <span className="brand-copy"><span className="title">{PRODUCT_NAME}</span><span className="subtitle">{t('논리 시뮬레이션')} · v{APP_VERSION}</span></span>
        </span>
        <span className="auth-grow" />
        <LangButton />
      </header>
      <main className="auth-main">
        <AuthHero />
        {children}
      </main>
    </div>
  );
}

/** Picture panel. Decorative: a row of stations joined by a material flow line. */
function AuthHero() {
  const stations = [0, 1, 2, 3, 4];
  return (
    <div className="auth-hero" aria-hidden="true">
      <div className="auth-hero-copy">
        <span className="auth-hero-rule" />
        <span className="auth-hero-name">Aurora<br /><b>Concept Designer</b></span>
        <span className="auth-hero-tag">EQUIPMENT CONCEPT · LOGIC SIMULATION</span>
      </div>
      <svg className="auth-hero-art" viewBox="0 0 360 200" fill="none">
        <path className="flow" d="M20 128H340" />
        {stations.map((i) => (
          <g key={i} transform={`translate(${28 + i * 64} 0)`}>
            <rect className="unit" x="0" y="84" width="48" height="64" rx="6" />
            <rect className={`dev d${i % 4}`} x="10" y="96" width="28" height="12" rx="3" />
            <circle className={`dot d${i % 4}`} cx="24" cy="128" r="4" />
            <path className="post" d="M24 84V60" />
            <circle className={`lamp d${i % 4}`} cx="24" cy="54" r="5" />
          </g>
        ))}
      </svg>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="auth-field"><span>{label}</span>{children}</label>;
}

function useSubmit<T>(send: () => Promise<{ ok: boolean; error?: string; data: T }>, onOk: (data: T) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const r = await send();
    setBusy(false);
    if (r.ok) onOk(r.data);
    else setError(errorText(r.error, (r.data as { wait?: number }).wait));
  };
  return { busy, error, submit };
}

function CardHead({ sub }: { sub: string }) {
  return <>
    <h1 className="auth-title">Aurora <b>Concept Designer</b></h1>
    <p className="auth-sub">{sub}</p>
  </>;
}

function LoginCard({ notice, canSignup, onSignup, onDone }: { notice: string; canSignup: boolean; onSignup: () => void; onDone: (u: ServerUser) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const { busy, error, submit } = useSubmit(
    () => api<{ user: ServerUser }>('/api/login', { username, password, remember }),
    (d) => onDone(d.user),
  );
  return (
    <form className="auth-card" data-auth-card="login" onSubmit={submit} aria-label={t('로그인')}>
      <CardHead sub={t('로그인이 필요합니다')} />
      {notice && <p className="auth-note" role="status">{notice}</p>}
      <Field label={t('아이디')}><input name="username" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
      <Field label={t('비밀번호')}><input name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <label className="auth-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('로그인 유지 (14일)')}</label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="primary auth-submit" disabled={busy || !username.trim() || !password}>{busy ? t('로그인 중…') : t('로그인')}</button>
      {canSignup && <p className="auth-foot">{t('계정이 없으신가요?')} <button type="button" className="auth-link" onClick={onSignup}>{t('가입')}</button></p>}
      <p className="auth-help">{t('비밀번호를 잊었으면 관리자가 사용자 관리에서 바꿔 줄 수 있습니다.')}</p>
    </form>
  );
}

function SignupCard({ mode, onBack, onDone }: { mode: 'approval' | 'open'; onBack: () => void; onDone: (status: 'pending' | 'active') => void }) {
  const [f, setF] = useState({ username: '', displayName: '', email: '', team: '', password: '', again: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((cur) => ({ ...cur, [k]: e.target.value }));
  const mismatch = f.again.length > 0 && f.password !== f.again;
  const { busy, error, submit } = useSubmit(
    () => api<{ status: 'pending' | 'active' }>('/api/signup', { username: f.username, displayName: f.displayName, email: f.email, team: f.team, password: f.password }),
    (d) => onDone(d.status),
  );
  return (
    <form className="auth-card" data-auth-card="signup" onSubmit={submit} aria-label={t('가입')}>
      <CardHead sub={mode === 'approval' ? t('가입 신청 — 관리자가 승인하면 로그인할 수 있습니다') : t('가입 — 바로 로그인할 수 있습니다')} />
      <Field label={t('아이디')}><input name="username" autoComplete="username" autoFocus value={f.username} onChange={set('username')} /></Field>
      <Field label={t('이름')}><input name="displayName" autoComplete="name" value={f.displayName} onChange={set('displayName')} /></Field>
      <Field label={t('이메일')}><input name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
      <Field label={t('소속 (선택)')}><input name="team" value={f.team} onChange={set('team')} /></Field>
      <Field label={t('비밀번호 (8자 이상)')}><input name="password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
      <Field label={t('비밀번호 확인')}><input name="again" type="password" autoComplete="new-password" value={f.again} onChange={set('again')} /></Field>
      {mismatch && <p className="auth-error" role="alert">{t('비밀번호 확인이 다릅니다.')}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="primary auth-submit" disabled={busy || mismatch || !f.username.trim() || !f.email.trim() || !f.password || !f.again}>{busy ? t('보내는 중…') : mode === 'approval' ? t('가입 신청') : t('가입')}</button>
      <p className="auth-foot">{t('이미 계정이 있으신가요?')} <button type="button" className="auth-link" onClick={onBack}>{t('로그인')}</button></p>
    </form>
  );
}

function SetupCard({ onDone }: { onDone: (u: ServerUser) => void }) {
  const [f, setF] = useState({ username: '', displayName: '', email: '', password: '', again: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((cur) => ({ ...cur, [k]: e.target.value }));
  const mismatch = f.again.length > 0 && f.password !== f.again;
  const { busy, error, submit } = useSubmit(
    () => api<{ user: ServerUser }>('/api/setup', { username: f.username, displayName: f.displayName, email: f.email, password: f.password }),
    (d) => onDone(d.user),
  );
  return (
    <form className="auth-card" data-auth-card="setup" onSubmit={submit} aria-label={t('관리자 계정 만들기')}>
      <CardHead sub={t('처음 실행 — 관리자 계정을 만듭니다')} />
      <Field label={t('아이디')}><input name="username" autoComplete="username" autoFocus value={f.username} onChange={set('username')} /></Field>
      <Field label={t('이름')}><input name="displayName" autoComplete="name" value={f.displayName} onChange={set('displayName')} /></Field>
      <Field label={t('이메일 (선택)')}><input name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
      <Field label={t('비밀번호 (8자 이상)')}><input name="password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
      <Field label={t('비밀번호 확인')}><input name="again" type="password" autoComplete="new-password" value={f.again} onChange={set('again')} /></Field>
      {mismatch && <p className="auth-error" role="alert">{t('비밀번호 확인이 다릅니다.')}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="primary auth-submit" disabled={busy || mismatch || !f.username.trim() || !f.password || !f.again}>{busy ? t('만드는 중…') : t('관리자 계정 만들기')}</button>
      <p className="auth-help">{t('이 계정으로 가입 신청을 승인하고 다른 사용자를 관리합니다.')}</p>
    </form>
  );
}
