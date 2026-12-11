// @vitest-environment jsdom
// TURN-109: workspace home and the three button fixes left from TURN-108.
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyProject } from '../src/model/factory';
import type { History } from '../src/model/history';
import { buildSampleProject } from '../src/model/sample';
import { saveProject, VIEW_KEY } from '../src/storage/localStore';
import * as W from '../src/storage/workspaces';
import { App } from '../src/ui/App';
import { loadView } from '../src/ui/viewSettings';
import { projectHomeStatus, WorkspaceHome } from '../src/ui/WorkspaceHome';
import type { ProjectListRow } from '../src/ui/WorkspacePanels';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
});

async function mount() {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const seen: { h: History | null } = { h: null };
  root = createRoot(el);
  await act(async () => { root!.render(<App onHistory={(h) => { seen.h = h; }} />); });
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  };
  const key = async (node: Element, k: string) => {
    await act(async () => { node.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });
  };
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement | undefined;
  const home = () => el.querySelector('.home-main')!;
  const names = () => [...home().querySelectorAll('[data-home-project]')].map((node) => node.querySelector('.home-project-name')!.textContent);
  const sideNames = () => [...el.querySelectorAll('.proj-list .exitem .nm')].map((node) => node.textContent);
  return { el, click, key, btn, home, names, sideNames, history: () => seen.h! };
}

function row(partial: Partial<ProjectListRow> & Pick<ProjectListRow, 'id' | 'name'>): ProjectListRow {
  return { tabKey: null, current: false, open: false, dirty: false, savedRevision: 1, savedAt: '2026-12-01T00:00:00.000Z', ...partial };
}

describe('TURN-109 button fixes', () => {
  it('AC1 the tree fold controls stay icon buttons with the same names', async () => {
    const u = await mount();
    const open = u.el.querySelector('[aria-label="트리 모두 펼치기"]') as HTMLButtonElement;
    const shut = u.el.querySelector('[aria-label="트리 모두 접기"]') as HTMLButtonElement;
    expect(open.classList.contains('icon')).toBe(true);
    expect(shut.classList.contains('icon')).toBe(true);
    expect(open.getAttribute('title')).toBe('트리 모두 펼치기');
    expect(shut.getAttribute('title')).toBe('트리 모두 접기');
    expect(open.textContent?.trim()).toBe('');
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css).toMatch(/\.canvas-rail \.rail-tools button\.small\.icon:not\(\.danger\):not\(\.primary\) \{[^}]*width:\s*24px/);
    expect(css).toMatch(/\.canvas-rail \.rail-tools button\.small\.icon:not\(\.danger\):not\(\.primary\) \{[^}]*padding:\s*0/);
    expect(css).toMatch(/\.sb-tree \.rail-tools \.exlabel \{[^}]*text-overflow:\s*ellipsis/);
    expect(css).toMatch(/\.canvas-rail \.rail-tools, \.canvas-rail \.rail-station \{[^}]*flex-wrap:\s*nowrap/);
  });

  it('AC2 button text does not wrap, and a tight action row wraps the row', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const button = css.slice(css.indexOf('\nbutton {'), css.indexOf('}', css.indexOf('\nbutton {')));
    expect(button).toMatch(/white-space:\s*nowrap/);
    expect(css).toMatch(/\.prop-actions \{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.prop-actions > button \{[^}]*flex:\s*0 0 auto/);
    expect(css).toMatch(/\.itemspop \.item-jump \{[^}]*white-space:\s*normal/);
    expect(css).toMatch(/\.cmd-row \{[^}]*white-space:\s*normal/);
  });

  it('AC3 the run toolbar and the conditions button are the 28px control', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css).toMatch(/\.app \.ws-run > \.toolbar\.tool-pills > button,\s*\.app \.ws-run > \.toolbar\.tool-pills select \{ height: var\(--size-control-h\)/);
    expect(css).not.toMatch(/\.toolbar\.tool-pills > button,\s*\.app \.ws-run > \.toolbar\.tool-pills select \{ height: 32px/);
    const run = readFileSync('src/ui/run3d.css', 'utf8');
    expect(run).toMatch(/\.run-conditions > button \{[^}]*height:\s*var\(--size-control-h\)/);
    expect(run).toMatch(/\.run-conditions > button \{[^}]*min-height:\s*var\(--size-control-h\)/);
    expect(run).toMatch(/\.run-conditions > button \{[^}]*white-space:\s*nowrap/);
    expect(run).not.toMatch(/min-height:\s*44px/);
  });
});

describe('TURN-109 workspace home', () => {
  it('AC4 the head names the workspace and starts a blank project or the wizard', async () => {
    const u = await mount();
    const head = u.home();
    expect(head.querySelector('h1')!.textContent).toBe('기본 Workspace');
    expect(head.textContent).toContain('프로젝트를 골라 이어서 하거나 새로 만듭니다');
    expect(head.textContent).not.toContain('어떤 장비를 설계할까요');
    const view = head.querySelector('[aria-label="보기"]')!;
    expect(view.getAttribute('role')).toBe('group');
    expect(view.querySelector('[aria-label="카드"]')!.getAttribute('aria-pressed')).toBe('true');
    await u.click(u.btn('뼈대부터', head));
    expect(head.querySelector('[data-starter-wizard]')!.getAttribute('data-starter-step')).toBe('1');
    expect(head.querySelector('[data-home-projects]')).toBeNull();
    expect(head.querySelector('[data-sample-gallery]')).toBeNull();
    await u.click(u.btn('취소', head.querySelector('[data-starter-wizard]')!));
    expect(head.querySelector('[data-sample-gallery]')).not.toBeNull();
    const before = u.history().present.id;
    await u.click(head.querySelector('[data-home-new]'));
    expect(u.el.querySelector('.home-main')).toBeNull();
    expect(u.history().present.units).toEqual([]);
    expect(u.history().present.id).not.toBe(before);
  });

  it('AC5 this workspace lists the same projects, in the same order, and hides the other workspace', async () => {
    const newer = { ...buildSampleProject(), id: 'prj-new', name: '최근 라인' };
    const older = { ...emptyProject('예전 라인'), id: 'prj-old' };
    const outside = { ...emptyProject('다른 집'), id: 'prj-out' };
    expect(saveProject(localStorage, older, new Date('2026-01-01T00:00:00Z')).ok).toBe(true);
    expect(saveProject(localStorage, newer, new Date('2026-06-01T00:00:00Z')).ok).toBe(true);
    expect(saveProject(localStorage, outside, new Date('2026-07-01T00:00:00Z')).ok).toBe(true);
    localStorage.setItem(W.WS_KEY, JSON.stringify({
      formatVersion: 1,
      activeId: W.DEFAULT_WS_ID,
      workspaces: [
        { id: W.DEFAULT_WS_ID, name: '기본 Workspace', createdAt: '2026-01-01', updatedAt: '2026-01-01', projectIds: ['prj-new', 'prj-old'] },
        { id: 'ws-other', name: '다른 Workspace', createdAt: '2026-01-01', updatedAt: '2026-01-01', projectIds: ['prj-out'] },
      ],
    }));
    const u = await mount();
    expect(u.home().querySelector('[data-home-count]')!.textContent).toBe('2');
    expect(u.names()).toEqual(['최근 라인', '예전 라인']);
    expect(u.sideNames()).toEqual(u.names());
    expect(u.home().textContent).not.toContain('다른 집');
  });

  it('AC6 the chosen view is kept, and an old save without the key opens as cards', async () => {
    expect(loadView(null).homeView).toBe('card');
    localStorage.setItem(VIEW_KEY, JSON.stringify({ theme: 'B', home: true, tourSeen: true }));
    expect(loadView(localStorage).homeView).toBe('card');
    localStorage.setItem(VIEW_KEY, JSON.stringify({ homeView: 'nope', home: true, tourSeen: true }));
    expect(loadView(localStorage).homeView).toBe('card');
    localStorage.setItem(VIEW_KEY, JSON.stringify({ homeView: 'table', home: true, tourSeen: true }));
    expect(loadView(localStorage).homeView).toBe('table');

    localStorage.clear();
    const u = await mount();
    expect(u.home().getAttribute('data-home-view')).toBe('card');
    expect(u.home().querySelector('[data-home-projects]')!.tagName).toBe('DIV');
    await u.click(u.home().querySelector('[aria-label="목록"]'));
    expect(u.home().querySelector('[aria-label="목록"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(u.home().querySelector('[aria-label="카드"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(u.home().querySelector('[data-home-projects]')!.tagName).toBe('TABLE');
    expect(JSON.parse(localStorage.getItem(VIEW_KEY)!).homeView).toBe('table');

    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const again = await mount();
    expect(again.home().getAttribute('data-home-view')).toBe('table');
    expect(again.home().querySelector('[aria-label="목록"]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('AC7 a card or a row opens the project, and the badge distinguishes the three states', async () => {
    const saved = { ...buildSampleProject(), id: 'prj-saved', name: '저장된 라인' };
    expect(saveProject(localStorage, saved, new Date('2026-06-01T00:00:00Z')).ok).toBe(true);
    const u = await mount();
    const badge = (name: string) => {
      const card = [...u.home().querySelectorAll('[data-home-project]')].find((node) => node.querySelector('.home-project-name')!.textContent === name)!;
      return card.querySelector('.status-word')!.textContent;
    };
    expect(badge('저장된 라인')).toBe('작업 중');
    await u.click(u.home().querySelector('[data-home-new]'));
    await u.click(u.btn('홈'));
    const blankName = u.names().find((name) => name !== '저장된 라인')!;
    expect(badge(blankName)).toBe('작업 중');
    expect(badge('저장된 라인')).toBe('저장됨');
    const savedCard = [...u.home().querySelectorAll('[data-home-project]')].find((node) => node.querySelector('.home-project-name')!.textContent === '저장된 라인')!;
    await u.click(savedCard);
    expect(u.el.querySelector('.home-main')).toBeNull();
    expect(u.el.querySelector('.workbar')!.textContent).toContain('저장된 라인');
    await u.click(u.btn('홈'));
    expect(badge('저장된 라인')).toBe('작업 중');
    expect(badge(blankName)).toBe('저장 안 됨');
    const marks = [...u.home().querySelectorAll('.status-mark')].map((node) => `${node.querySelector('.status-sym')!.textContent}${node.querySelector('.status-word')!.textContent}`);
    expect(marks).toContain('▶작업 중');
    expect(marks).toContain('●저장 안 됨');

    const closed = { ...emptyProject('닫힌 라인'), id: 'prj-closed' };
    expect(saveProject(localStorage, closed, new Date('2026-08-01T00:00:00Z')).ok).toBe(true);
    expect(saveProject(localStorage, saved, new Date('2026-09-01T00:00:00Z')).ok).toBe(true);
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const listed = await mount();
    await listed.click(listed.home().querySelector('[aria-label="목록"]'));
    const line = [...listed.home().querySelectorAll('[data-home-project]')].find((node) => node.querySelector('.home-project-name')!.textContent === '닫힌 라인') as HTMLElement;
    expect(line.tagName).toBe('TR');
    expect(line.querySelector('.status-word')!.textContent).toBe('저장됨');
    line.focus();
    await listed.key(line, 'Enter');
    expect(listed.el.querySelector('.home-main')).toBeNull();
    expect(listed.el.querySelector('.workbar')!.textContent).toContain('닫힌 라인');
  });

  it('AC7 Space on a card opens that project', async () => {
    const u = await mount();
    const card = u.home().querySelector('[data-home-project]') as HTMLButtonElement;
    const name = card.querySelector('.home-project-name')!.textContent;
    card.focus();
    await u.key(card, ' ');
    expect(u.el.querySelector('.home-main')).toBeNull();
    expect(u.el.querySelector('.workbar')!.textContent).toContain(name);
  });

  it('AC8 an empty project list keeps the empty actions, and the gallery still opens a sample', async () => {
    const seen: string[] = [];
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () => {
      root!.render(<WorkspaceHome
        wsName="빈 Workspace"
        rows={[]}
        homeView="card"
        onHomeView={() => {}}
        emphasizeTour={false}
        tourSeen
        onTour={() => {}}
        onBlank={() => seen.push('blank')}
        onSample={() => seen.push('sample')}
        onManage={() => seen.push('manage')}
        onOpen={() => {}}
        templates={[]}
        onOpenSample={(kind) => seen.push(kind)}
        onCreateStarter={() => false}
        unsaved={null}
      />);
    });
    expect(el.querySelector('.empty-line')!.textContent).toContain('저장된 프로젝트가 없습니다');
    const empty = el.querySelector('[data-empty]')!;
    await act(async () => { empty.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(seen).toContain('blank');
    const gallery = el.querySelector('[data-sample-open="flow"]') as HTMLButtonElement;
    expect(gallery.textContent?.trim()).toBe('열기');
    await act(async () => { gallery.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(seen).toContain('flow');
    expect(projectHomeStatus(row({ id: 'a', name: '지금', current: true, open: true, dirty: true }))).toEqual({ status: 'active', word: '작업 중' });
    expect(projectHomeStatus(row({ id: 'b', name: '고침', current: false, open: true, dirty: true, savedRevision: null, savedAt: null }))).toEqual({ status: 'undetermined', word: '저장 안 됨', mark: '●' });
    expect(projectHomeStatus(row({ id: 'c', name: '보관', current: false, open: false, dirty: false }))).toEqual({ status: 'pending', word: '저장됨' });
  });

  it('AC9 the card grid uses a 240px minimum and long names ellipsize', () => {
    const css = readFileSync('src/ui/workspace-home.css', 'utf8');
    expect(css).toMatch(/grid-template-columns:\s*repeat\(auto-fill,\s*minmax\(240px,\s*1fr\)\)/);
    expect(css).toMatch(/gap:\s*var\(--space-16\)/);
    expect(css).toMatch(/\.home-project-name \{[^}]*text-overflow:\s*ellipsis/);
    expect(css).toMatch(/\.home-project-name \{[^}]*white-space:\s*nowrap/);
    expect(css).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
  });

  it('AC10 css hex lines stay at 37', () => {
    let n = 0;
    for (const name of readdirSync('src/ui').filter((file) => file.endsWith('.css'))) {
      for (const line of readFileSync(`src/ui/${name}`, 'utf8').split('\n')) {
        if (/#[0-9A-Fa-f]{3,8}\b/.test(line)) n += 1;
      }
    }
    expect(n).toBe(37);
  });
});
