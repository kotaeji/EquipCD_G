// TURN-108 screenshots. Viewport 1280×800, plus overflow checks at 1024 and 1440. Device scale 1.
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
    const doc = document.documentElement;
    const button = document.querySelector('button.btn-main.secondary, button.btn-main.primary');
    const field = document.querySelector('input:not([type=checkbox]):not([type=radio]), select');
    const badge = document.querySelector('.badge, .status-mark, button.st-badge');
    const card = document.querySelector('.card, .starter-card, .home-card');
    const read = (el) => {
      if (!el) return null;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        h: Math.round(r.height),
        radius: s.borderRadius,
        bg: s.backgroundColor,
        fontSize: s.fontSize,
      };
    };
    return {
      scrollWidth: doc.scrollWidth,
      scrollHeight: doc.scrollHeight,
      clientWidth: doc.clientWidth,
      clientHeight: doc.clientHeight,
      button: read(button),
      field: read(field),
      badge: read(badge),
      card: read(card),
      clipped: [...document.querySelectorAll('button, .badge, .status-mark')].filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 28 || r.height < 2 || r.bottom < 0 || r.top > window.innerHeight) return false;
        if (el.closest('.react-flow, .diagram-canvas, .rf-host')) return false;
        if (el.classList.contains('twisty') || el.classList.contains('icon')) return false;
        return el.scrollWidth > el.clientWidth + 2;
      }).slice(0, 6).map((el) => `${el.className} | ${(el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)} | ${Math.round(el.clientWidth)}/${el.scrollWidth}`),
    };
  });
  await page.screenshot({ path: `${out}/${name}` });
  return box;
}

async function appearance(page, mode) {
  const name = mode === 'dark' ? '다크 테마' : '라이트 테마';
  const radio = page.getByRole('radio', { name });
  if (await radio.count()) {
    await radio.click();
    await page.waitForTimeout(200);
  }
}

function checkFit(box, width, height = 800) {
  if (box.scrollWidth !== width || box.scrollHeight !== height) {
    throw new Error(`scroll ${box.scrollWidth}x${box.scrollHeight} expected ${width}x${height}`);
  }
  if (box.clipped?.length) throw new Error(`clipped ${JSON.stringify(box.clipped)}`);
}

async function openSample(page) {
  await page.locator('[data-sample-open="sample"]').click();
  await page.waitForTimeout(300);
}

async function step(page, id) {
  await page.locator(`.stepper [data-stepid="${id}"] .st-go`).click();
  await page.waitForTimeout(250);
}

const measures = {};
const page = await openPage(1280, 800);
measures.homeLight = await shot(page, 'TURN-108-home-light-1280.png');
checkFit(measures.homeLight, 1280);
await appearance(page, 'dark');
measures.homeDark = await shot(page, 'TURN-108-home-dark-1280.png');
checkFit(measures.homeDark, 1280);
await appearance(page, 'light');

await openSample(page);
await step(page, 'library');
await page.locator('.subtabs button', { hasText: '입력 후보표' }).click();
await page.waitForTimeout(200);
measures.inputLight = await shot(page, 'TURN-108-input-light-1280.png');
checkFit(measures.inputLight, 1280);
await appearance(page, 'dark');
measures.inputDark = await shot(page, 'TURN-108-input-dark-1280.png');
await appearance(page, 'light');

await page.locator('.subtabs button', { hasText: '에셋 라이브러리' }).click();
await page.waitForTimeout(200);
measures.cardsLight = await shot(page, 'TURN-108-cards-light-1280.png');
checkFit(measures.cardsLight, 1280);
await appearance(page, 'dark');
measures.cardsDark = await shot(page, 'TURN-108-cards-dark-1280.png');
await appearance(page, 'light');

await step(page, 'canvas');
measures.layoutLight = await shot(page, 'TURN-108-layout-light-1280.png');
checkFit(measures.layoutLight, 1280);
await appearance(page, 'dark');
measures.layoutDark = await shot(page, 'TURN-108-layout-dark-1280.png');
await appearance(page, 'light');

await page.locator('#layout-tab-diagram').click();
await page.waitForTimeout(400);
measures.diagramLight = await shot(page, 'TURN-108-diagram-light-1280.png');
checkFit(measures.diagramLight, 1280);
await appearance(page, 'dark');
measures.diagramDark = await shot(page, 'TURN-108-diagram-dark-1280.png');
await appearance(page, 'light');

await step(page, 'attributes');
const device = page.locator('.tree [role="treeitem"]').first();
if (await device.count()) await device.click();
await page.waitForTimeout(200);
measures.attrLight = await shot(page, 'TURN-108-attributes-light-1280.png');
checkFit(measures.attrLight, 1280);
await appearance(page, 'dark');
measures.attrDark = await shot(page, 'TURN-108-attributes-dark-1280.png');
await appearance(page, 'light');

await step(page, 'sequence');
measures.seqLight = await shot(page, 'TURN-108-sequence-light-1280.png');
checkFit(measures.seqLight, 1280);
await appearance(page, 'dark');
measures.seqDark = await shot(page, 'TURN-108-sequence-dark-1280.png');
await appearance(page, 'light');

await step(page, 'check');
measures.checkLight = await shot(page, 'TURN-108-check-light-1280.png');
checkFit(measures.checkLight, 1280);
await appearance(page, 'dark');
measures.checkDark = await shot(page, 'TURN-108-check-dark-1280.png');
await appearance(page, 'light');

await step(page, 'run');
measures.runLight = await shot(page, 'TURN-108-run-light-1280.png');
checkFit(measures.runLight, 1280);
await appearance(page, 'dark');
measures.runDark = await shot(page, 'TURN-108-run-dark-1280.png');
await appearance(page, 'light');

await page.getByRole('button', { name: '보기 설정' }).click();
await page.waitForTimeout(200);
measures.settings = await shot(page, 'TURN-108-settings-light-1280.png');
const dialog = await page.evaluate(() => {
  const modal = document.querySelector('.modal');
  if (!modal) return null;
  const s = getComputedStyle(modal);
  const r = modal.getBoundingClientRect();
  const actions = document.querySelector('.modal-actions');
  const buttons = actions ? [...actions.querySelectorAll('button')].map((b) => b.textContent?.trim()) : [];
  return { w: Math.round(r.width), h: Math.round(r.height), radius: s.borderRadius, buttons, clipped: r.bottom > window.innerHeight || r.right > window.innerWidth };
});
if (!dialog || dialog.clipped) throw new Error(`settings dialog ${JSON.stringify(dialog)}`);
measures.dialog = dialog;
await page.keyboard.press('Escape');
await page.close();

for (const width of [1024, 1440]) {
  const narrow = await openPage(width, 800);
  await openSample(narrow);
  await step(narrow, 'canvas');
  const box = await narrow.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
  }));
  if (box.scrollWidth !== width) throw new Error(`${width} scrollWidth ${box.scrollWidth}`);
  measures[`w${width}`] = box;
  await narrow.close();
}

console.log(JSON.stringify({ errors, measures }, null, 2));
await browser.close();
if (errors.length) process.exit(1);
