// TURN-106. Title bar (app-wide) and top bar (this project).
// Export and the undo history fold into 「더 보기」 when the top bar is short.
// Title-bar buttons stay on the bar.
import { cloneElement, isValidElement, useCallback, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { APP_VERSION, PRODUCT_NAME } from '../model/types';
import { BannerArt } from './BannerArt';
import { BrandMark } from './BrandMark';
import { ContextMenu } from './ContextMenu';
import { AppIcon, IconLabel } from './Icon';
import {
  headerTier, measureHeaderOverflow, sameIds, type HeaderTier,
} from './headerOverflow';
import type { BannerOverlay, BannerSettings } from './viewSettings';
import { t } from './i18n';
import './header-bar.css';

interface Props {
  viewportWidth: number;
  banner: BannerSettings;
  /** Painted overlay. May be higher than the stored value when dark auto-dark is on. */
  bannerOverlay: BannerOverlay;
  dirty: boolean;
  helpOpen: boolean;
  /** Workspace / Project · rev · save chip · save time. Stays on the left of the top bar. */
  lead: ReactNode;
  /** Account menu, when signed in to the Aurora CD server. Sits last in the title bar. */
  account?: ReactNode;
  /** Theme cycle button and, when signed in, the bell. They sit before help, as in Software Genome. */
  themeButton?: ReactNode;
  bell?: ReactNode;
  undo: ReactNode;
  redo: ReactNode;
  /** Undo history. Folds into 「더 보기」 after export. */
  history: ReactNode;
  onSave: () => void;
  exportOpen: boolean;
  onToggleExport: () => void;
  onExport: () => void;
  onPrint: () => void;
  onViewSettings: () => void;
  onHelp: (opener: HTMLElement) => void;
  fileRef: RefObject<HTMLInputElement>;
  onImportFile: (file: File) => void;
}

export function HeaderBar({
  viewportWidth, banner, bannerOverlay, dirty, helpOpen, lead, account, themeButton, bell, undo, redo, history,
  onSave, exportOpen, onToggleExport, onExport, onPrint, onViewSettings, onHelp,
  fileRef, onImportFile,
}: Props) {
  const barRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const tier: HeaderTier = headerTier(viewportWidth);
  const [collapsed, setCollapsed] = useState<string[]>(() => (tier === 'compact' ? ['undo-history', 'export-json'] : []));
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const measuring = useRef(false);
  const closeMenu = useCallback(() => setMenuAt(null), []);

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const apply = () => {
      if (measuring.current) return;
      measuring.current = true;
      try {
        const next = measureHeaderOverflow(bar, headerTier(window.innerWidth || viewportWidth));
        setCollapsed((cur) => (sameIds(cur, next) ? cur : next));
      } finally { measuring.current = false; }
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [viewportWidth, dirty, helpOpen]);

  const hidden = (id: string) => collapsed.includes(id);
  const cls = (base: string, id: string) => (hidden(id) ? `${base} header-overflow` : base);
  const run = (id: string, opener: HTMLElement) => {
    closeMenu();
    if (id === 'export-json') onExport();
    else if (id === 'print-view') onPrint();
    else if (id === 'view-settings') onViewSettings();
    else if (id === 'help') onHelp(opener);
    else barRef.current?.querySelector<HTMLButtonElement>(`[data-overflow="${id}"]`)?.click();
  };
  const menuItems = collapsed.flatMap((id) => {
    if (id === 'export-json') return [{ id: 'export-json', label: 'JSON 내보내기' }, { id: 'print-view', label: '인쇄용 보기' }];
    const button = barRef.current?.querySelector<HTMLButtonElement>(`[data-overflow="${id}"]`);
    const label = button?.getAttribute('aria-label') || button?.textContent?.replace(/\s+/g, ' ').trim() || id;
    return [{ id, label }];
  });

  const subtitle = <span className="subtitle">{t('논리 시뮬레이션')} · v{APP_VERSION}</span>;
  return (
    <>
      <header className="header" data-header-tier={tier} data-banner={banner.on ? 'on' : 'off'}>
        {banner.on && (
          <div className="header-banner" data-preset={banner.preset} data-banner-overlay={bannerOverlay} aria-hidden="true">
            <BannerArt preset={banner.preset} />
            <div className="header-banner-overlay" style={{ opacity: bannerOverlay }} />
            <div className="header-banner-fade" />
          </div>
        )}
        <span className="brand" aria-label={`${PRODUCT_NAME} ${APP_VERSION}`}>
          <BrandMark />
          {banner.on
            ? <span className="brand-copy"><span className="title">{PRODUCT_NAME}</span>{subtitle}</span>
            : <span className="title">{PRODUCT_NAME}</span>}
        </span>
        {!banner.on && subtitle}
        <span className="grow" />
        <span className="header-tools">
          {themeButton}
          <button type="button" className="icon" data-help-toggle aria-expanded={helpOpen} aria-label={t('도움말')} title={t('도움말')} onClick={(e) => onHelp(e.currentTarget)}><AppIcon id="help" /></button>
          {bell}
          {account ?? <button type="button" className="icon" aria-label={t('보기 설정')} title={t('보기 설정')} onClick={onViewSettings}><AppIcon id="view-settings" /></button>}
        </span>
      </header>
      <div ref={barRef} className="workbar" aria-label="현재 작업">
        <div className="work-lead">{lead}</div>
        <div className="work-actions">
          {undo}
          {redo}
          {isValidElement(history) ? cloneElement(history as ReactElement<{ overflowHidden?: boolean }>, { overflowHidden: hidden('undo-history') }) : history}
          <div className="export-anchor">
            <button type="button" className={cls('btn-main secondary', 'export-json')} data-overflow="export-json" aria-haspopup="menu" aria-expanded={exportOpen} aria-controls="export-menu" onClick={onToggleExport}><IconLabel id="export-json">{t('내보내기')}</IconLabel></button>
            {exportOpen && <div id="export-menu" className="export-pop" role="menu" aria-label="내보내기">
              <button type="button" role="menuitem" onClick={onExport}><IconLabel id="export-json">JSON 내보내기</IconLabel></button>
              <button type="button" role="menuitem" onClick={onPrint}><IconLabel id="print-view">인쇄용 보기</IconLabel></button>
            </div>}
          </div>
          <button
            type="button"
            ref={moreRef}
            className={collapsed.length === 0 ? 'btn-main secondary header-overflow' : 'btn-main secondary'}
            data-header-more
            aria-label={t('더 보기')}
            aria-haspopup="menu"
            aria-expanded={menuAt !== null}
            onClick={(e) => {
              if (menuAt) { closeMenu(); return; }
              const r = e.currentTarget.getBoundingClientRect();
              setMenuAt({ x: r.left, y: r.bottom });
            }}
          >
            <IconLabel id="object-more">{t('더 보기')}</IconLabel>
          </button>
          <button className="btn-main primary" data-jump="save" onClick={onSave} aria-label={dirty ? t('저장, 저장 안 됨') : t('저장')}><IconLabel id="save">{t('저장')}{dirty ? <span className="save-dot" aria-hidden="true" /> : null}</IconLabel></button>
          <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportFile(f); e.target.value = ''; }} />
        </div>
        {menuAt && menuItems.length > 0 && createPortal(
          <ContextMenu
            x={menuAt.x}
            y={menuAt.y}
            kind="header"
            menuLabel="더 보기"
            items={menuItems}
            returnFocus={moreRef.current}
            anchor={moreRef.current}
            onRun={(id) => run(id, moreRef.current ?? document.body)}
            onClose={closeMenu}
          />,
          document.body,
        )}
      </div>
    </>
  );
}
