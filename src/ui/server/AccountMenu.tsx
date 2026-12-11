// Title-bar account menu, shown when signed in to the Aurora CD server.
// Same items as Software Genome: who is signed in, my account, view settings, (admin) admin settings, sign out.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '../Icon';
import { StaticModalFrame } from '../WorkspacePanels';
import { api, errorText, useServerSession, type ServerUser } from './session';
import { t, useLang } from '../i18n';

type Dialog = 'account' | null;

const appRoot = () => document.querySelector('.app') ?? document.body;

export function AccountMenu({ onViewSettings, onAdmin }: { onViewSettings: () => void; onAdmin: () => void }) {
  const session = useServerSession();
  useLang();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const user = session.user;
  if (!user) return null;
  const pick = (d: Dialog) => { setOpen(false); setDialog(d); };
  const close = () => { setDialog(null); button.current?.focus(); };
  const label = t('계정 메뉴 — {name}', { name: user.displayName });
  return (
    <span className="account-wrap" ref={wrap}>
      <button ref={button} type="button" className="account-avatar" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>{(user.displayName || user.username || '?').slice(0, 1).toUpperCase()}</button>
      {open && <div className="account-pop" role="menu" aria-label={t('계정 메뉴')}>
        <div className="account-head"><b>{user.displayName}</b><small>{user.username}{user.role === 'admin' ? t(' · 관리자') : ''}</small></div>
        <button type="button" role="menuitem" onClick={() => pick('account')}><AppIcon id="account" />{t('내 계정')}</button>
        <button type="button" role="menuitem" onClick={() => { setOpen(false); onViewSettings(); }}><AppIcon id="view-settings" />{t('보기 설정')}</button>
        {user.role === 'admin' && <button type="button" role="menuitem" onClick={() => { setOpen(false); onAdmin(); }}><AppIcon id="users" />{t('관리자 설정')}</button>}
        <button type="button" role="menuitem" onClick={() => { setOpen(false); void session.logout(); }}><AppIcon id="logout" />{t('로그아웃')}</button>
      </div>}
      {dialog === 'account' && createPortal(<AccountDialog user={user} onSaved={session.refresh} onClose={close} />, appRoot())}
    </span>
  );
}

function AccountDialog({ user, onSaved, onClose }: { user: ServerUser; onSaved: () => Promise<void>; onClose: () => void }) {
  const [profile, setProfile] = useState({ displayName: user.displayName, email: user.email, team: user.team });
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwNote, setPwNote] = useState<{ ok: boolean; text: string } | null>(null);
  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api('/api/account', { ...profile, lang: user.lang });
    setNote(r.ok ? { ok: true, text: t('저장했습니다.') } : { ok: false, text: errorText(r.error) });
    if (r.ok) await onSaved();
  };
  const mismatch = pw.again.length > 0 && pw.next !== pw.again;
  const savePw = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api('/api/account/password', { current: pw.current, next: pw.next });
    setPwNote(r.ok ? { ok: true, text: t('비밀번호를 바꿨습니다. 다른 기기의 로그인은 풀립니다.') } : { ok: false, text: errorText(r.error) });
    if (r.ok) setPw({ current: '', next: '', again: '' });
  };
  return (
    <StaticModalFrame title={t('내 계정')} onCancel={onClose}>
      <form className="account-form" onSubmit={saveProfile} aria-label={t('프로필')}>
        <p className="muted">{t('아이디')} {user.username}{user.role === 'admin' ? t(' · 관리자') : ''}</p>
        <label className="auth-field"><span>{t('이름')}</span><input value={profile.displayName} maxLength={60} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} /></label>
        <label className="auth-field"><span>{t('이메일')}</span><input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></label>
        <label className="auth-field"><span>{t('소속')}</span><input value={profile.team} maxLength={60} onChange={(e) => setProfile({ ...profile, team: e.target.value })} /></label>
        {note && <p className={note.ok ? 'account-ok' : 'auth-error'} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
        <div className="row"><button type="submit" className="btn-main primary">{t('저장')}</button></div>
      </form>
      <form className="account-form" onSubmit={savePw} aria-label={t('비밀번호 바꾸기')}>
        <h4>{t('비밀번호 바꾸기')}</h4>
        <label className="auth-field"><span>{t('지금 비밀번호')}</span><input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
        <label className="auth-field"><span>{t('새 비밀번호 (8자 이상)')}</span><input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
        <label className="auth-field"><span>{t('새 비밀번호 확인')}</span><input type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></label>
        {mismatch && <p className="auth-error" role="alert">{t('비밀번호 확인이 다릅니다.')}</p>}
        {pwNote && <p className={pwNote.ok ? 'account-ok' : 'auth-error'} role={pwNote.ok ? 'status' : 'alert'}>{pwNote.text}</p>}
        <div className="row"><button type="submit" className="btn-main secondary" disabled={mismatch || !pw.current || !pw.next || !pw.again}>{t('비밀번호 바꾸기')}</button></div>
      </form>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn-main secondary" onClick={onClose}>{t('닫기')}</button></div>
    </StaticModalFrame>
  );
}
