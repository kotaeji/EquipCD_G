// TURN-111 screenshots. Viewport 1280×800, plus 1024 and 1440 fit checks. Device scale 1.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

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

async function appearance(page, mode) {
  const name = mode === 'dark' ? '다크 테마' : '라이트 테마';
  await page.getByRole('radio', { name }).click();
  await page.waitForTimeout(150);
}

async function metrics(page) {
  return page.evaluate(() => {
    const app = document.querySelector('.app');
    const doc = document.documentElement;
    const bar = document.querySelector('.statusbar');
    const title = document.querySelector('.stage-title, .home-title');
    const rows = getComputedStyle(app).gridTemplateRows.split(' ').map((s) => Math.round(parseFloat(s)));
    const titleStyle = title ? getComputedStyle(title) : null;
    return {
      rows,
      statusH: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
      titleSize: titleStyle ? titleStyle.fontSize : null,
      titleWeight: titleStyle ? titleStyle.fontWeight : null,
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
}

const steps = [
  ['library', '1-library'],
  ['canvas', '2-layout'],
  ['attributes', '3-attributes'],
  ['sequence', '4-sequence'],
  ['check', '5-check'],
  ['run', '6-run'],
];

const measures = {};
const page = await openPage(1280);
await page.locator('[data-home-new]').click();
await page.getByRole('button', { name: '홈' }).click();
await page.waitForTimeout(150);
measures.home = await metrics(page);
checkFit(measures.home, 1280);
if (measures.home.rows[2] !== 32 || measures.home.statusH !== 32) throw new Error(`status ${JSON.stringify(measures.home)}`);
if (measures.home.titleSize !== '18px' || !['700', 'bold'].includes(measures.home.titleWeight)) {
  throw new Error(`home title ${measures.home.titleSize} ${measures.home.titleWeight}`);
}
await shot(page, 'TURN-111-home-light-1280.png');
await appearance(page, 'dark');
await shot(page, 'TURN-111-home-dark-1280.png');
await appearance(page, 'light');

await page.getByRole('button', { name: '보기 설정' }).click();
const dialog = page.getByRole('alertdialog', { name: '보기 설정' });
await dialog.waitFor();
await shot(page, 'TURN-111-settings-look-light-1280.png');
await dialog.getByRole('tab', { name: '작업' }).click();
await shot(page, 'TURN-111-settings-work-light-1280.png');
await dialog.getByRole('tab', { name: '화면' }).click();
await shot(page, 'TURN-111-settings-screen-light-1280.png');
await dialog.getByRole('tab', { name: '모양' }).click();
const banner = dialog.getByRole('checkbox', { name: '헤더 배너 보이기' });
if (!(await banner.isChecked())) await banner.click();
await dialog.locator('input[name="banner-preset"][value="line"]').click();
await dialog.locator('input[name="banner-overlay"][value="0.15"]').click();
await dialog.getByRole('button', { name: '닫기' }).click();
await dialog.waitFor({ state: 'hidden' });
measures.line = await page.evaluate(() => {
  const paths = [...document.querySelectorAll('.banner-art[data-preset="line"] path')].map((node) => ({
    width: node.getAttribute('stroke-width'),
    opacity: node.getAttribute('stroke-opacity'),
  }));
  return { paths, overlay: document.querySelector('.header-banner')?.getAttribute('data-banner-overlay') };
});
await shot(page, 'TURN-111-line-weak-light-1280.png');
await appearance(page, 'dark');
await shot(page, 'TURN-111-line-weak-dark-1280.png');
await appearance(page, 'light');
await page.getByRole('button', { name: '보기 설정' }).click();
await dialog.waitFor();
await dialog.getByRole('checkbox', { name: '헤더 배너 보이기' }).click();
await dialog.getByRole('button', { name: '닫기' }).click();

await page.getByRole('button', { name: '시작하기' }).click();
await page.waitForTimeout(200);

for (const [id, file] of steps) {
  await page.locator(`.stepper [data-stepid="${id}"] .st-go`).click();
  await page.waitForTimeout(id === 'canvas' ? 400 : 200);
  if (id === 'canvas') await page.locator('#layout-tab-diagram').click();
  if (id === 'check') await page.locator('.check-line').scrollIntoViewIfNeeded();
  const box = await metrics(page);
  checkFit(box, 1280);
  if (box.titleSize !== '18px') throw new Error(`${id} title ${box.titleSize}`);
  if (box.statusH !== 32) throw new Error(`${id} status ${box.statusH}`);
  measures[id] = box;
  await shot(page, `TURN-111-${file}-light-1280.png`);
  await appearance(page, 'dark');
  await shot(page, `TURN-111-${file}-dark-1280.png`);
  await appearance(page, 'light');
}

measures.checks = await page.evaluate(() => {
  const read = (sel) => {
    const label = document.querySelector(sel);
    if (!label) return null;
    const input = label.querySelector('input');
    const lr = label.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    return {
      labelH: Math.round(lr.height),
      inputH: Math.round(ir.height),
      inputW: Math.round(ir.width),
      dy: Math.round((ir.top + ir.height / 2) - (lr.top + lr.height / 2)),
    };
  };
  return { gap: read('.check-line'), option: read('.run3d-check') };
});

await page.getByRole('button', { name: '탐색기 접기' }).click();
await page.waitForTimeout(150);
measures.rail = await page.evaluate(() => {
  const row = document.querySelector('.explorer.collapsed .stepper .st');
  const go = row.querySelector('.st-go').getBoundingClientRect();
  const badge = row.querySelector('.badge').getBoundingClientRect();
  const dot = getComputedStyle(row.querySelector('.badge'), '::after');
  const overlap = !(go.bottom <= badge.top + 0.5 || badge.bottom <= go.top + 0.5);
  return {
    go: { w: Math.round(go.width), h: Math.round(go.height) },
    badge: { w: Math.round(badge.width), h: Math.round(badge.height) },
    dot: { w: dot.width, h: dot.height },
    overlap,
  };
});
if (measures.rail.badge.w < 24 || measures.rail.badge.h < 24 || measures.rail.overlap) {
  throw new Error(`rail ${JSON.stringify(measures.rail)}`);
}
await page.locator('.explorer.collapsed [data-step-badge="library"]').click();
await page.waitForTimeout(150);
measures.railPop = await page.locator('.itemspop').isVisible();
await shot(page, 'TURN-111-rail-light-1280.png');
await page.keyboard.press('Escape');
await page.close();

const narrow = await openPage(1024);
measures.w1024 = await metrics(narrow);
checkFit(measures.w1024, 1024);
await shot(narrow, 'TURN-111-home-light-1024.png');
await narrow.getByRole('button', { name: '시작하기' }).click();
await narrow.locator('.stepper [data-stepid="canvas"] .st-go').click();
await narrow.locator('#layout-tab-diagram').click();
await narrow.waitForTimeout(300);
measures.layout1024 = await metrics(narrow);
checkFit(measures.layout1024, 1024);
await shot(narrow, 'TURN-111-layout-light-1024.png');
await narrow.getByRole('button', { name: '보기 설정' }).click();
const bannerOn = narrow.getByRole('checkbox', { name: '헤더 배너 보이기' });
await bannerOn.click();
await narrow.getByRole('button', { name: '닫기' }).click();
measures.banner1024 = await metrics(narrow);
checkFit(measures.banner1024, 1024);
await narrow.close();

const wide = await openPage(1440);
await wide.getByRole('button', { name: '보기 설정' }).click();
await wide.getByRole('checkbox', { name: '헤더 배너 보이기' }).click();
await wide.getByRole('button', { name: '닫기' }).click();
measures.w1440 = await metrics(wide);
checkFit(measures.w1440, 1440);
await wide.getByRole('button', { name: '시작하기' }).click();
await wide.locator('.stepper [data-stepid="canvas"] .st-go').click();
measures.layout1440 = await metrics(wide);
checkFit(measures.layout1440, 1440);
await wide.close();

if (errors.length) throw new Error(errors.join('\n'));
writeFileSync(`${out}/TURN-111-measures.json`, JSON.stringify(measures, null, 2));
console.log(JSON.stringify(measures, null, 2));
await browser.close();
