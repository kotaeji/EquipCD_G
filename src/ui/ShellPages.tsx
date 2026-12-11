// Shell pages reached from the sidebar's bottom menu, as in Software Genome: status, workspace settings, admin settings.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { IconLabel } from './Icon';
import { AdminWorkspacesPanel, MailPanel, ServerStatusSection } from './PortalPanels';
import { Tabs } from './Tabs';
import { api, errorText, useServerSession, type ServerUser, type SignupMode } from './server/session';

export function ShellPage({ title, sub, page, onClose, children }: { title: string; sub?: string; page: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="workspace ws-full shell-page" data-shell-page={page}>
      <header className="shell-page-head">
        <h1>{title}</h1>
        <span className="grow" />
        <button type="button" onClick={onClose}><IconLabel id="close">닫기</IconLabel></button>
      </header>
      {sub && <p className="shell-page-sub">{sub}</p>}
      {children}
    </div>
  );
}

export interface StatusNumbers {
  workspaces: number;
  projects: number;
  openTabs: number;
  unsaved: number;
  current: { name: string; units: number; devices: number; steps: number };
}

/** Status. Counts for this browser's workspaces; on a server an admin also sees accounts. */
export function StatusPage({ numbers, storageNote, onClose }: { numbers: StatusNumbers; storageNote: string; onClose: () => void }) {
  const { user, server } = useServerSession();
  const card = (key: string, value: number | string, label: string) => <div className="status-card" data-stat={key}><b>{value}</b><span>{label}</span></div>;
  return (
    <ShellPage title="현황" page="status" sub="지금 Workspace 와 프로젝트의 수입니다." onClose={onClose}>
      <div className="status-cards">
        {card('workspaces', numbers.workspaces, 'Workspace')}
        {card('projects', numbers.projects, '프로젝트 (지금 Workspace)')}
        {card('open', numbers.openTabs, '열린 탭')}
        {card('unsaved', numbers.unsaved, '저장 안 된 탭')}
      </div>
      <section className="shell-section" aria-label="지금 프로젝트">
        <h2>지금 프로젝트 — {numbers.current.name}</h2>
        <div className="status-cards">
          {card('units', numbers.current.units, 'Unit')}
          {card('devices', numbers.current.devices, 'Device')}
          {card('steps', numbers.current.steps, '시퀀스 단계')}
        </div>
      </section>
      {user && <ServerStatusSection />}
      <p className="shell-page-sub" data-stat-where="">{server ? (user ? `서버에 로그인함 — ${user.displayName}. ` : '서버로 열림(로그인 꺼짐). ') : '서버 없이 열림. '}{storageNote}</p>
    </ShellPage>
  );
}

interface AdminUser extends ServerUser { status: 'active' | 'pending' | 'rejected'; disabled: boolean; createdAt: string; lastLogin: string }
interface SignupSetting { mode: SignupMode; domains: string }

const STATUS_WORD: Record<AdminUser['status'], string> = { active: '사용 중', pending: '승인 대기', rejected: '거절됨' };
const MODE_WORD: Record<SignupMode, string> = { approval: '관리자 승인 후', open: '바로 가입', closed: '가입 받지 않음' };

/** Users and sign-up. Admin only; the server checks again. */
export function UsersPanel({ me, onChanged }: { me: ServerUser; onChanged?: () => void }) {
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
    onChanged?.();
  };
  const saveSignup = async (next: SignupSetting) => {
    setSignup(next);
    const r = await api('/api/admin/signup', next);
    if (!r.ok) setError(errorText(r.error));
  };
  const pending = users?.filter((u) => u.status === 'pending').length ?? 0;
  return <>
    <section className="shell-section" aria-label="가입">
      <h2>가입</h2>
      <div className="users-signup">
        <label className="auth-field"><span>가입 방식</span>
          <select aria-label="가입 방식" value={signup.mode} onChange={(e) => void saveSignup({ ...signup, mode: e.target.value as SignupMode })}>
            {(Object.keys(MODE_WORD) as SignupMode[]).map((m) => <option key={m} value={m}>{MODE_WORD[m]}</option>)}
          </select></label>
        <label className="auth-field"><span>허용 이메일 도메인 (쉼표로 구분, 비우면 모두)</span>
          <input aria-label="허용 이메일 도메인" value={signup.domains} onChange={(e) => setSignup({ ...signup, domains: e.target.value })} onBlur={() => void saveSignup(signup)} /></label>
      </div>
    </section>
    <section className="shell-section" aria-label="사용자" id="admin-users">
      <h2>사용자</h2>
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
    </section>
  </>;
}

export type AdminTab = 'users' | 'workspaces' | 'mail';

export function AdminPage({ tab, onTab, onChanged, onClose }: { tab: AdminTab; onTab: (t: AdminTab) => void; onChanged: () => void; onClose: () => void }) {
  const { user } = useServerSession();
  if (user?.role !== 'admin') {
    return <ShellPage title="관리자 설정" page="admin" onClose={onClose}><p className="shell-page-sub">관리자만 볼 수 있습니다.</p></ShellPage>;
  }
  return (
    <ShellPage title="관리자 설정" page="admin" sub="사용자와 가입, Workspace 요청과 소유자, 알림 메일을 관리합니다." onClose={onClose}>
      <Tabs label="관리자 설정" idBase="admin" value={tab} onChange={onTab} tabs={[
        // Only the open tab is mounted, so each visit reads fresh data (a request may have arrived since).
        { id: 'users', label: '사용자 · 가입', panel: tab === 'users' ? <div className="shell-tab-body"><UsersPanel me={user} onChanged={onChanged} /></div> : null },
        { id: 'workspaces', label: 'Workspace 요청', panel: tab === 'workspaces' ? <div className="shell-tab-body"><AdminWorkspacesPanel onChanged={onChanged} /></div> : null },
        { id: 'mail', label: '메일', panel: tab === 'mail' ? <div className="shell-tab-body"><MailPanel /></div> : null },
      ]} />
    </ShellPage>
  );
}
