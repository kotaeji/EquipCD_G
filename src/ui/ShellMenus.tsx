// Shell menus that follow Software Genome: workspace switcher, theme cycle, notifications.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { AppIcon } from './Icon';
import { api, useServerSession } from './server/session';
import './shell-menus.css';
import { t } from './i18n';

/** Close on a press outside and on Escape. Escape returns focus to the opener. */
function usePopover(wrap: RefObject<HTMLElement>, opener: RefObject<HTMLElement>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); opener.current?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true); };
  }, [open, close, wrap, opener]);
}

export interface SwitcherWorkspace { id: string; name: string; count: number; /** Server storage: owner id, and whether this account only reads it. */ owner?: string; readOnly?: boolean }

/** Sidebar top row. Shows the current workspace; the menu switches workspace or opens workspace settings. */
export function WorkspaceSwitcher({ workspaces, activeId, disabled, onSwitch, onManage }: {
  workspaces: SwitcherWorkspace[];
  activeId: string;
  disabled?: boolean;
  onSwitch: (id: string) => void;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  usePopover(wrap, button, open, close);
  const cur = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
  const mark = (name: string) => Array.from(name.trim())[0]?.toUpperCase() || 'W';
  return (
    <div className="sb-ws-wrap" ref={wrap}>
      <button ref={button} type="button" className="sb-row sb-ws-main" id="explorer-workspace" data-sb="workspace"
        aria-haspopup="menu" aria-expanded={open} aria-label={`Workspace ${cur?.name ?? ''}`} title={`Workspace ${cur?.name ?? ''}`}
        onClick={() => setOpen((v) => !v)}>
        <span className="sb-mark" aria-hidden="true">{mark(cur?.name ?? '')}</span>
        <span className="sb-ws-name">{cur?.name}{cur?.readOnly && <span className="sb-ws-lock" data-ws-lock="" title={t('읽기 전용')}><AppIcon id="lock" /></span>}</span>
        <AppIcon id="unfold" />
      </button>
      {open && <div className="shell-pop sb-ws-pop" role="menu" aria-label="Workspace">
        <div className="shell-pop-label">Workspace</div>
        {workspaces.map((w) => {
          const on = w.id === activeId;
          return <button key={w.id} type="button" role="menuitemradio" aria-checked={on} className={on ? 'on' : ''} data-ws-pick={w.id}
            disabled={disabled && !on} title={on ? t('현재 Workspace') : t('전환하면 열린 탭이 닫힙니다 (저장 안 된 변경은 먼저 묻습니다)')}
            onClick={() => { setOpen(false); if (!on) onSwitch(w.id); }}>
            <span className="sb-mark sm" aria-hidden="true">{mark(w.name)}</span>
            <span className="grow">{w.name}{w.owner ? <small className="shell-pop-owner"> · {w.owner}</small> : null}</span>
            {w.readOnly && <span className="shell-pop-count" title={t('읽기 전용')}><AppIcon id="lock" /></span>}
            <span className="shell-pop-count">{on ? <AppIcon id="check-mark" /> : w.count}</span>
          </button>;
        })}
        <div className="shell-pop-sep" />
        <button type="button" role="menuitem" data-ws-manage="" onClick={() => { setOpen(false); onManage(); }}><AppIcon id="view-settings" />{t('Workspace 관리')}</button>
      </div>}
    </div>
  );
}

export type ThemeMode = 'system' | 'light' | 'dark';
const THEME_WORD: Record<ThemeMode, string> = { system: '시스템 설정 따름', light: '라이트', dark: '다크' };
const THEME_NEXT: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_ICON: Record<ThemeMode, string> = { system: 'theme-system', light: 'theme-light', dark: 'theme-dark' };

/** Title-bar theme button. One press moves system → light → dark → system. */
export function ThemeCycleButton({ mode, onMode }: { mode: ThemeMode; onMode: (next: ThemeMode) => void }) {
  const next = THEME_NEXT[mode];
  const label = t('화면 테마: {now} — 누르면 {next}', { now: t(THEME_WORD[mode]), next: t(THEME_WORD[next]) });
  return <button type="button" className="icon" data-theme-cycle={mode} aria-label={label} title={label} onClick={() => onMode(next)}><AppIcon id={THEME_ICON[mode]} /></button>;
}

export interface AdminTodo { signup: number; workspaces: number; feedback: number }

/** What waits for an admin decision. Empty for everyone else. `refresh` reads it again after a decision. */
export function useAdminTodo(): { todo: AdminTodo; refresh: () => void } {
  const { user } = useServerSession();
  const admin = user?.role === 'admin';
  const [todo, setTodo] = useState<AdminTodo>({ signup: 0, workspaces: 0, feedback: 0 });
  const refresh = useCallback(() => {
    if (!admin) { setTodo({ signup: 0, workspaces: 0, feedback: 0 }); return; }
    void api<{ signup?: number; workspaces?: number; feedback?: number }>('/api/admin/todo').then((r) => {
      if (r.ok) setTodo({ signup: Number(r.data.signup) || 0, workspaces: Number(r.data.workspaces) || 0, feedback: Number(r.data.feedback) || 0 });
    });
  }, [admin]);
  useEffect(() => { refresh(); }, [refresh]);
  return { todo, refresh };
}

/** Title-bar bell. For an admin it lists what waits for a decision; for others it is empty for now. */
export function BellMenu({ todo, onRefresh, onSignups, onWorkspaces, onFeedback }: { todo: AdminTodo; onRefresh: () => void; onSignups: () => void; onWorkspaces: () => void; onFeedback: () => void }) {
  const { user } = useServerSession();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  usePopover(wrap, button, open, close);
  if (!user) return null;
  const total = todo.signup + todo.workspaces + todo.feedback;
  const label = total > 0 ? t('알림 {n}건', { n: total }) : t('알림');
  return (
    <span className="shell-pop-wrap" ref={wrap}>
      <button ref={button} type="button" className="icon bell" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => { setOpen((v) => !v); onRefresh(); }}>
        <AppIcon id="bell" />{total > 0 && <span className="bell-dot" aria-hidden="true">{total}</span>}
      </button>
      {open && <div className="shell-pop right" role="menu" aria-label={t('알림')}>
        {total === 0 && <div className="shell-pop-empty">{t('새 알림이 없습니다')}</div>}
        {todo.signup > 0 && <button type="button" role="menuitem" data-bell="signup" onClick={() => { setOpen(false); onSignups(); }}><AppIcon id="account" /><span className="grow">{t('가입 신청')}</span><span className="shell-pop-count">{todo.signup}</span></button>}
        {todo.workspaces > 0 && <button type="button" role="menuitem" data-bell="workspaces" onClick={() => { setOpen(false); onWorkspaces(); }}><AppIcon id="nav-workspaces" /><span className="grow">{t('Workspace 요청')}</span><span className="shell-pop-count">{todo.workspaces}</span></button>}
        {todo.feedback > 0 && <button type="button" role="menuitem" data-bell="feedback" onClick={() => { setOpen(false); onFeedback(); }}><AppIcon id="nav-feedback" /><span className="grow">{t('의견 · 접수')}</span><span className="shell-pop-count">{todo.feedback}</span></button>}
      </div>}
    </span>
  );
}
