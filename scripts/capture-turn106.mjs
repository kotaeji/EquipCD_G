// TURN-106 screenshots. Viewports 1280×800 and 1024×800, device scale 1.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] ?? 'docs/turns';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const errors = [];

async function openPage(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  return page;
}

async function shot(page, name) {
  const box = await page.evaluate(() => {
    const header = document.querySelector('.header');
    const work = document.querySelector('.workbar');
    const app = document.querySelector('.app');
    const rows = app ? getComputedStyle(app).gridTemplateRows : '';
    const hs = header ? header.getBoundingClientRect() : null;
    const ws = work ? work.getBoundingClientRect() : null;
    return {
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientWidth: document.documentElement.clientWidth,
      clientHeight: document.documentElement.clientHeight,
      headerH: hs ? Math.round(hs.height) : null,
      workH: ws ? Math.round(ws.height) : null,
      headerW: hs ? Math.round(hs.width) : null,
      workW: ws ? Math.round(ws.width) : null,
      rows,
      overflowX: header && work ? header.scrollWidth > header.clientWidth + 1 || work.scrollWidth > work.clientWidth + 1 : null,
    };
  });
  await page.screenshot({ path: `${out}/${name}` });
  return box;
}

async function appearance(page, mode) {
  await page.getByRole('radio', { name: mode === 'dark' ? '다크 테마' : '라이트 테마' }).click();
  await page.waitForTimeout(200);
}

function checkBar(box, width) {
  if (box.headerH !== 40 || box.workH !== 48) throw new Error(`bar size ${box.headerH}/${box.workH}`);
  if (box.scrollWidth !== width || box.scrollHeight !== 800) throw new Error(`scroll ${box.scrollWidth}x${box.scrollHeight}`);
  if (box.overflowX) throw new Error(`bar overflow ${JSON.stringify(box)}`);
}

const measures = {};
const page = await openPage(1280, 800);
const order = await page.evaluate(() => {
  const text = (b) => b.getAttribute('aria-label') || (b.textContent || '').replace(/\s+/g, ' ').trim();
  return {
    header: [...document.querySelectorAll('.header button')].map(text),
    actions: [...document.querySelectorAll('.workbar .work-actions button')].map(text),
    sep: document.querySelector('.work-sep')?.textContent,
    subtitle: document.querySelector('.header .subtitle')?.textContent,
  };
});
if (order.sep !== '/') throw new Error(`sep ${order.sep}`);
if (!order.subtitle?.startsWith('논리 시뮬레이션 · v')) throw new Error(order.subtitle);
if (order.header.join('|') !== '명령 · 대상 찾기|보기 설정|도움말') throw new Error(order.header.join('|'));
measures.homeLight = await shot(page, 'TURN-106-home-light-1280.png');
checkBar(measures.homeLight, 1280);
const dot = await page.evaluate(() => {
  const save = document.querySelector('[data-jump="save"]');
  const mark = save.querySelector('.save-dot');
  const word = [...save.querySelectorAll('.icon-host')[0].childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.includes('저장'));
  const wr = word ? document.createRange() : null;
  if (wr) { wr.selectNodeContents(word); }
  const text = wr ? wr.getBoundingClientRect() : null;
  const box = mark.getBoundingClientRect();
  const overlaps = text && !(box.right <= text.left || box.left >= text.right || box.bottom <= text.top || box.top >= text.bottom);
  return { overlaps, text: text && { l: text.left, r: text.right }, dot: { l: box.left, r: box.right } };
});
if (dot.overlaps) throw new Error(`save dot covers the word ${JSON.stringify(dot)}`);
console.log('save-dot', JSON.stringify(dot));
await page.getByRole('button', { name: '내보내기' }).click();
const menuHit = await page.evaluate(() => {
  const menu = document.querySelector('#export-menu');
  const r = menu.getBoundingClientRect();
  const mid = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { w: r.width, h: r.height, top: r.top, hit: mid?.closest('#export-menu') ? 'menu' : mid?.className || mid?.tagName };
});
if (menuHit.hit !== 'menu' || menuHit.h < 40) throw new Error(`export menu clipped ${JSON.stringify(menuHit)}`);
console.log('export-menu', JSON.stringify(menuHit));
await page.screenshot({ path: `${out}/TURN-106-export-light-1280.png` });
await page.keyboard.press('Escape');
await page.locator('#export-menu').waitFor({ state: 'hidden' }).catch(() => page.getByRole('button', { name: '내보내기' }).click());
await page.getByRole('button', { name: '보기 설정' }).click();
await page.getByRole('button', { name: '닫기' }).click();
await page.getByRole('button', { name: '도움말', exact: true }).click();
const helpOpen = await page.locator('[data-help-panel]').count();
if (!helpOpen) throw new Error('help did not open');
await page.getByRole('button', { name: '도움말', exact: true }).click();
await appearance(page, 'dark');
measures.homeDark = await shot(page, 'TURN-106-home-dark-1280.png');
await appearance(page, 'light');

await page.locator('[data-sample-open="sample"]').click();
await page.locator('.stepper [data-stepid="canvas"] .st-go').click();
await page.waitForTimeout(300);
measures.layoutLight = await shot(page, 'TURN-106-layout-light-1280.png');
checkBar(measures.layoutLight, 1280);
await appearance(page, 'dark');
measures.layoutDark = await shot(page, 'TURN-106-layout-dark-1280.png');
await appearance(page, 'light');

await page.locator('#layout-tab-diagram').click();
await page.waitForTimeout(400);
measures.diagramLight = await shot(page, 'TURN-106-diagram-light-1280.png');
await appearance(page, 'dark');
measures.diagramDark = await shot(page, 'TURN-106-diagram-dark-1280.png');
await appearance(page, 'light');

await page.locator('.stepper [data-stepid="run"] .st-go').click();
await page.waitForTimeout(400);
measures.runLight = await shot(page, 'TURN-106-run-light-1280.png');
checkBar(measures.runLight, 1280);
await appearance(page, 'dark');
measures.runDark = await shot(page, 'TURN-106-run-dark-1280.png');
await page.close();

const narrow = await openPage(1024, 800);
await narrow.locator('[data-sample-open="sample"]').click();
await narrow.waitForTimeout(300);
await narrow.getByRole('button', { name: '더 보기' }).click();
await narrow.waitForTimeout(200);
measures.more = await shot(narrow, 'TURN-106-more-light-1024.png');
checkBar(measures.more, 1024);
const menu = await narrow.locator('[role="menuitem"]').allTextContents();
if (menu.join('|') !== '실행 취소 이력|JSON 내보내기|인쇄용 보기') throw new Error(menu.join('|'));
await narrow.locator('[role="menuitem"]', { hasText: '실행 취소 이력' }).click();
if (!(await narrow.locator('[aria-label="실행 취소 이력"]').count())) throw new Error('history did not open');
await narrow.close();

console.log(JSON.stringify({ errors, measures }, null, 2));
await browser.close();
if (errors.length) process.exit(1);
