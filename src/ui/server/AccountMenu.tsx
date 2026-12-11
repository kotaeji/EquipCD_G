// Title-bar account menu, shown when signed in to the Aurora CD server.
// Same items as Software Genome: who is signed in, my account, (admin) users, sign out.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '../Icon';
import { StaticModalFrame } from '../WorkspacePanels';
import { api, errorText, useServerSession, type ServerUser, type SignupMode } from './session';

type Dialog = 'account' | 'users' | null;

const appRoot = () => document.querySelector('.app') ?? document.body;

export function AccountMenu() {
  const session = useServerSession();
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
  const label = `계정 메뉴 — ${user.displayName}`;
  return (
    <span className="account-wrap" ref={wrap}>
      <button ref={button} type="button" className="account-avatar" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>{(user.displayName || user.username || '?').slice(0, 1).toUpperCase()}</button>
      {open && <div className="account-pop" role="menu" aria-label="계정 메뉴">
        <div className="account-head"><b>{user.displayName}</b><small>{user.username}{user.role === 'admin' ? ' · 관리자' : ''}</small></div>
        <button type="button" role="menuitem" onClick={() => pick('account')}><AppIcon id="account" />내 계정</button>
        {user.role === 'admin' && <button type="button" role="menuitem" onClick={() => pick('users')}><AppIcon id="users" />사용자 관리</button>}
        <button type="button" role="menuitem" onClick={() => { setOpen(false); void session.logout(); }}><AppIcon id="logout" />로그아웃</button>
      </div>}
      {dialog === 'account' && createPortal(<AccountDialog user={user} onSaved={session.refresh} onClose={close} />, appRoot())}
      {dialog === 'users' && createPortal(<UsersDialog me={user} onClose={close} />, appRoot())}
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
    setNote(r.ok ? { ok: true, text: '저장했습니다.' } : { ok: false, text: errorText(r.error) });
    if (r.ok) await onSaved();
  };
  const mismatch = pw.again.length > 0 && pw.next !== pw.again;
  const savePw = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api('/api/account/password', { current: pw.current, next: pw.next });
    setPwNote(r.ok ? { ok: true, text: '비밀번호를 바꿨습니다. 다른 기기의 로그인은 풀립니다.' } : { ok: false, text: errorText(r.error) });
    if (r.ok) setPw({ current: '', next: '', again: '' });
  };
  return (
    <StaticModalFrame title="내 계정" onCancel={onClose}>
      <form className="account-form" onSubmit={saveProfile} aria-label="프로필">
        <p className="muted">아이디 {user.username}{user.role === 'admin' ? ' · 관리자' : ''}</p>
        <label className="auth-field"><span>이름</span><input value={profile.displayName} maxLength={60} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} /></label>
        <label className="auth-field"><span>이메일</span><input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></label>
        <label className="auth-field"><span>소속</span><input value={profile.team} maxLength={60} onChange={(e) => setProfile({ ...profile, team: e.target.value })} /></label>
        {note && <p className={note.ok ? 'account-ok' : 'auth-error'} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
        <div className="row"><button type="submit" className="btn-main primary">저장</button></div>
      </form>
      <form className="account-form" onSubmit={savePw} aria-label="비밀번호 바꾸기">
        <h4>비밀번호 바꾸기</h4>
        <label className="auth-field"><span>지금 비밀번호</span><input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
        <label className="auth-field"><span>새 비밀번호 (8자 이상)</span><input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
        <label className="auth-field"><span>새 비밀번호 확인</span><input type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></label>
        {mismatch && <p className="auth-error" role="alert">비밀번호 확인이 다릅니다.</p>}
        {pwNote && <p className={pwNote.ok ? 'account-ok' : 'auth-error'} role={pwNote.ok ? 'status' : 'alert'}>{pwNote.text}</p>}
        <div className="row"><button type="submit" className="btn-main secondary" disabled={mismatch || !pw.current || !pw.next || !pw.again}>비밀번호 바꾸기</button></div>
      </form>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn-main secondary" onClick={onClose}>닫기</button></div>
    </StaticModalFrame>
  );
}

interface AdminUser extends ServerUser { status: 'active' | 'pending' | 'rejected'; disabled: boolean; createdAt: string; lastLogin: string }
interface SignupSetting { mode: SignupMode; domains: string }

const STATUS_WORD: Record<AdminUser['status'], string> = { active: '사용 중', pending: '승인 대기', rejected: '거절됨' };
const MODE_WORD: Record<SignupMode, string> = { approval: '관리자 승인 후', open: '바로 가입', closed: '가입 받지 않음' };

function UsersDialog({ me, onClose }: { me: ServerUser; onClose: () => void }) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [signup, setSignup] = useState<SignupSetting>({ mode: 'approval', domains: '' });
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await api<{ users: AdminUser[]; signup: SignupSetting }>('/api/admin/users');
    if (r.ok) { setUsers(r.data.users); setSignup(r.data.signup); setError(''); } else setError(errorText(r.error));
  }, []);
  useEffect(() => { void load(); }, [load]);
  const change = async (id: number, body: Record<string, unknown>) => {
    const r = await api(`/api/admin/users/${id}`, body);
    if (!r.ok) setError(errorText(r.error));
    await load();
  };
  const saveSignup = async (next: SignupSetting) => {
    setSignup(next);
    const r = await api('/api/admin/signup', next);
    if (!r.ok) setError(errorText(r.error));
  };
  const pending = users?.filter((u) => u.status === 'pending').length ?? 0;
  return (
    <StaticModalFrame title="사용자 관리" onCancel={onClose}>
      <div className="users-signup">
        <label className="auth-field"><span>가입 방식</span>
          <select aria-label="가입 방식" value={signup.mode} onChange={(e) => void saveSignup({ ...signup, mode: e.target.value as SignupMode })}>
            {(Object.keys(MODE_WORD) as SignupMode[]).map((m) => <option key={m} value={m}>{MODE_WORD[m]}</option>)}
          </select></label>
        <label className="auth-field"><span>허용 이메일 도메인 (쉼표로 구분, 비우면 모두)</span>
          <input aria-label="허용 이메일 도메인" value={signup.domains} onChange={(e) => setSignup({ ...signup, domains: e.target.value })} onBlur={() => void saveSignup(signup)} /></label>
      </div>
      <p className="muted" role="status">사용자 {users?.length ?? 0}명{pending > 0 ? ` · 승인 대기 ${pending}명` : ''}</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <table className="grid users-table">
        <thead><tr><th>아이디</th><th>이름</th><th>이메일</th><th>상태</th><th>권한</th><th>동작</th></tr></thead>
        <tbody>
          {(users ?? []).map((u) => {
            const self = u.id === me.id;
            return <tr key={u.id} data-user={u.username} data-user-status={u.disabled ? 'disabled' : u.status}>
              <td>{u.username}</td><td>{u.displayName}</td><td>{u.email}</td>
              <td>{u.disabled ? '사용 중지' : STATUS_WORD[u.status]}</td>
              <td>{u.role === 'admin' ? '관리자' : '사용자'}</td>
              <td><div className="row">
                {u.status === 'pending' && <>
                  <button type="button" className="small primary" aria-label={`${u.username} 승인`} onClick={() => void change(u.id, { status: 'active' })}>승인</button>
                  <button type="button" className="small danger" aria-label={`${u.username} 거절`} onClick={() => void change(u.id, { status: 'rejected' })}>거절</button>
                </>}
                {u.status === 'rejected' && <button type="button" className="small" aria-label={`${u.username} 승인`} onClick={() => void change(u.id, { status: 'active' })}>승인</button>}
                {u.status === 'active' && !self && <>
                  <button type="button" className="small" aria-label={`${u.username} ${u.role === 'admin' ? '사용자로' : '관리자로'}`} onClick={() => void change(u.id, { role: u.role === 'admin' ? 'user' : 'admin' })}>{u.role === 'admin' ? '사용자로' : '관리자로'}</button>
                  <button type="button" className="small" aria-label={`${u.username} ${u.disabled ? '다시 쓰기' : '사용 중지'}`} onClick={() => void change(u.id, { disabled: !u.disabled })}>{u.disabled ? '다시 쓰기' : '사용 중지'}</button>
                </>}
                {self && <span className="muted">나</span>}
              </div></td>
            </tr>;
          })}
        </tbody>
      </table>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn-main secondary" onClick={onClose}>닫기</button></div>
    </StaticModalFrame>
  );
}
