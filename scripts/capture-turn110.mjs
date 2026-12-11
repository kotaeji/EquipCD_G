// TURN-110 screenshots. Viewport 1280×800, plus 1024 and 1440 fit checks. Device scale 1.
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
function watch(page) {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
}

async function openPage(width, height = 800) {
  const page = await browser.newPage();
  watch(page);
  await page.setViewportSize({ width, height });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/${name}` });
}

function dialog(page) {
  return page.getByRole('alertdialog', { name: '보기 설정' });
}

async function openSettings(page) {
  await page.getByRole('button', { name: '보기 설정' }).click();
  await dialog(page).waitFor();
  await page.waitForTimeout(200);
  const onTop = await page.evaluate(() => {
    const dlg = document.querySelector('[role="alertdialog"]');
    if (!dlg) return false;
    const r = dlg.getBoundingClientRect();
    const mid = document.elementFromPoint(r.left + r.width / 2, r.top + 24);
    return !!mid && dlg.contains(mid);
  });
  if (!onTop) throw new Error('보기 설정 is not the top layer');
}

async function closeSettings(page) {
  await dialog(page).getByRole('button', { name: '닫기' }).click();
  await dialog(page).waitFor({ state: 'hidden' });
}

async function appearance(page, mode) {
  const name = mode === 'dark' ? '다크 테마' : '라이트 테마';
  await page.getByRole('radio', { name }).click();
  await page.waitForTimeout(150);
}

async function showBanner(page, preset) {
  await openSettings(page);
  const box = dialog(page).getByRole('checkbox', { name: '헤더 배너 보이기' });
  if (!(await box.isChecked())) await box.click();
  if (preset) await dialog(page).locator(`input[name="banner-preset"][value="${preset}"]`).click();
  await closeSettings(page);
  await page.waitForTimeout(120);
}

async function metrics(page) {
  return page.evaluate(() => {
    const app = document.querySelector('.app');
    const header = document.querySelector('.header');
    const doc = document.documentElement;
    const rows = getComputedStyle(app).gridTemplateRows.split(' ').map((s) => Math.round(parseFloat(s)));
    const hr = header.getBoundingClientRect();
    return {
      rows,
      headerH: Math.round(hr.height),
      headerOverflow: header.scrollWidth > header.clientWidth + 1,
      scrollW: doc.scrollWidth,
      clientW: doc.clientWidth,
      scrollH: doc.scrollHeight,
      clientH: doc.clientHeight,
    };
  });
}

function checkFit(box, width, height = 800) {
  if (box.scrollW !== width || box.clientW !== width) throw new Error(`horizontal scroll ${box.scrollW} client ${box.clientW} expected ${width}`);
  if (box.scrollH !== height) throw new Error(`vertical scroll ${box.scrollH} expected ${height}`);
  if (box.headerOverflow) throw new Error(`header overflow ${JSON.stringify(box)}`);
}

const measures = {};
const page = await openPage(1280);
measures.off = await metrics(page);
checkFit(measures.off, 1280);
if (measures.off.headerH !== 40) throw new Error(`header off ${measures.off.headerH}`);
await shot(page, 'TURN-110-home-off-light-1280.png');
await appearance(page, 'dark');
await shot(page, 'TURN-110-home-off-dark-1280.png');
await appearance(page, 'light');

await openSettings(page);
await shot(page, 'TURN-110-settings-look-light-1280.png');
await dialog(page).locator('input[name="appearance-theme"][value="dark"]').click();
await page.waitForTimeout(150);
await shot(page, 'TURN-110-settings-look-dark-1280.png');
await dialog(page).locator('input[name="appearance-theme"][value="light"]').click();
await dialog(page).getByRole('tab', { name: '작업' }).click();
await shot(page, 'TURN-110-settings-work-light-1280.png');
await dialog(page).getByRole('tab', { name: '화면' }).click();
await shot(page, 'TURN-110-settings-screen-light-1280.png');
await dialog(page).getByRole('tab', { name: '모양' }).click();
const box = dialog(page).getByRole('checkbox', { name: '헤더 배너 보이기' });
await box.click();
await dialog(page).locator('input[name="banner-preset"][value="line"]').click();
await closeSettings(page);

measures.on = await metrics(page);
checkFit(measures.on, 1280);
if (measures.on.headerH !== 72) throw new Error(`header on ${measures.on.headerH}`);
if (measures.off.rows[1] - measures.on.rows[1] !== 32) {
  throw new Error(`body row ${measures.off.rows.join(',')} -> ${measures.on.rows.join(',')}`);
}
await shot(page, 'TURN-110-home-line-light-1280.png');
await appearance(page, 'dark');
await shot(page, 'TURN-110-home-line-dark-1280.png');
await appearance(page, 'light');

for (const [id, file] of [['blueprint', 'blueprint'], ['network', 'network'], ['solid', 'solid']]) {
  await showBanner(page, id);
  measures[id] = await metrics(page);
  checkFit(measures[id], 1280);
  await shot(page, `TURN-110-home-${file}-light-1280.png`);
  await appearance(page, 'dark');
  await shot(page, `TURN-110-home-${file}-dark-1280.png`);
  await appearance(page, 'light');
}

await showBanner(page, 'line');
await page.getByRole('button', { name: '도움말' }).click();
await page.waitForTimeout(200);
measures.help = await page.evaluate(() => {
  const help = document.querySelector('.help-panel')?.getBoundingClientRect();
  const header = document.querySelector('.header').getBoundingClientRect();
  return help ? {
    helpTop: Math.round(help.top),
    helpBottom: Math.round(help.bottom),
    helpRight: Math.round(help.right),
    headerBottom: Math.round(header.bottom),
    innerW: window.innerWidth,
    innerH: window.innerHeight,
  } : null;
});
if (!measures.help || measures.help.helpTop < measures.help.headerBottom - 1) throw new Error(`help overlaps header ${JSON.stringify(measures.help)}`);
if (measures.help.helpRight > measures.help.innerW + 1 || measures.help.helpBottom > measures.help.innerH + 1) {
  throw new Error(`help outside ${JSON.stringify(measures.help)}`);
}
await page.keyboard.press('Escape');
await page.waitForTimeout(150);

await page.getByRole('button', { name: '시작하기' }).click();
await page.locator('.stepper [data-stepid="canvas"] .st-go').click();
await page.locator('#layout-tab-diagram').click();
await page.waitForTimeout(300);
measures.layout = await metrics(page);
checkFit(measures.layout, 1280);
await shot(page, 'TURN-110-layout-line-light-1280.png');
await appearance(page, 'dark');
await shot(page, 'TURN-110-layout-line-dark-1280.png');
await page.getByRole('button', { name: '내보내기' }).click();
const menu = page.locator('#export-menu');
await menu.waitFor();
measures.exportMenu = await menu.boundingBox();
if (!measures.exportMenu) throw new Error('export menu missing');
if (measures.exportMenu.x < 0 || measures.exportMenu.y < 0 || measures.exportMenu.x + measures.exportMenu.width > 1280 + 1) {
  throw new Error(`export menu clipped ${JSON.stringify(measures.exportMenu)}`);
}
await page.close();

const narrow = await openPage(1024);
await showBanner(narrow, 'line');
measures.w1024 = await metrics(narrow);
checkFit(measures.w1024, 1024);
if (measures.w1024.headerH !== 72) throw new Error(`1024 header ${measures.w1024.headerH}`);
measures.explorer = await narrow.evaluate(() => {
  const explorer = document.querySelector('.explorer')?.getBoundingClientRect();
  const header = document.querySelector('.header').getBoundingClientRect();
  return explorer ? { top: Math.round(explorer.top), headerBottom: Math.round(header.bottom), right: Math.round(explorer.right) } : null;
});
if (!measures.explorer || measures.explorer.top < measures.explorer.headerBottom - 1) {
  throw new Error(`explorer overlaps banner ${JSON.stringify(measures.explorer)}`);
}
await openSettings(narrow);
const modal = await dialog(narrow).boundingBox();
if (!modal || modal.x < 0 || modal.y < 0 || modal.x + modal.width > 1024 + 1 || modal.y + modal.height > 800 + 1) {
  throw new Error(`settings clipped at 1024 ${JSON.stringify(modal)}`);
}
await closeSettings(narrow);
await shot(narrow, 'TURN-110-home-line-light-1024.png');
await narrow.close();

const wide = await openPage(1440);
await showBanner(wide, 'line');
measures.w1440 = await metrics(wide);
checkFit(measures.w1440, 1440);
if (measures.w1440.headerH !== 72) throw new Error(`1440 header ${measures.w1440.headerH}`);
await wide.getByRole('button', { name: '도움말' }).click();
await wide.waitForTimeout(200);
measures.helpWide = await wide.evaluate(() => {
  const help = document.querySelector('.help-panel')?.getBoundingClientRect();
  const header = document.querySelector('.header').getBoundingClientRect();
  return help ? { helpTop: Math.round(help.top), headerBottom: Math.round(header.bottom), helpRight: Math.round(help.right) } : null;
});
if (!measures.helpWide || measures.helpWide.helpTop < measures.helpWide.headerBottom - 1 || measures.helpWide.helpRight > 1441) {
  throw new Error(`wide help ${JSON.stringify(measures.helpWide)}`);
}
await wide.close();

if (errors.length) throw new Error(errors.join('\n'));
console.log(JSON.stringify(measures, null, 2));
await browser.close();
