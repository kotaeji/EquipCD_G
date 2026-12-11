// TURN-109 screenshots. Viewport 1280×800, plus 1024 and 1440 overflow checks. Device scale 1.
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

async function openPage(context, width, height, init) {
  const page = await context.newPage();
  watch(page);
  await page.setViewportSize({ width, height });
  if (init) await page.addInitScript(init);
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/${name}` });
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
  }));
}

function checkFit(box, width, height = 800) {
  if (box.scrollWidth !== width || box.scrollHeight !== height) {
    throw new Error(`scroll ${box.scrollWidth}x${box.scrollHeight} expected ${width}x${height}`);
  }
}

async function appearance(page, mode) {
  const name = mode === 'dark' ? '다크 테마' : '라이트 테마';
  await page.getByRole('radio', { name }).click();
  await page.waitForTimeout(200);
}

async function step(page, id) {
  await page.locator(`.stepper [data-stepid="${id}"] .st-go`).click();
  await page.waitForTimeout(250);
}

async function foldButtons(page) {
  return page.evaluate(() => {
    const rail = document.querySelector('.sb-tree .rail-tools');
    const explorer = document.querySelector('.explorer');
    if (!rail || !explorer) return null;
    const buttons = [...rail.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return {
        label: b.getAttribute('aria-label'),
        w: Math.round(r.width),
        h: Math.round(r.height),
        top: Math.round(r.top),
        left: Math.round(r.left),
        overflow: b.scrollWidth > b.clientWidth + 1,
      };
    });
    const rr = rail.getBoundingClientRect();
    const er = explorer.getBoundingClientRect();
    return {
      explorerW: Math.round(er.width),
      railOverflow: rail.scrollWidth > rail.clientWidth + 1,
      railW: Math.round(rr.width),
      buttons,
    };
  });
}

const measures = {};
const side2 = await browser.newContext();
for (const width of [224, 240]) {
  const page = await side2.newPage();
  watch(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript((w) => {
    localStorage.setItem('ecd.v1.userView', JSON.stringify({
      tourSeen: true,
      home: false,
      step: 'canvas',
      layoutTab: 'diagram',
      panels: { explorer: w, library: 256, canvas: 256, run: 380 },
    }));
  }, width);
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const info = await foldButtons(page);
  measures[`sidebar${width}`] = info;
  if (!info || info.explorerW !== width) throw new Error(`explorer ${width} measured ${JSON.stringify(info)}`);
  if (info.railOverflow) throw new Error(`rail overflow at ${width}`);
  if (info.buttons.length !== 2) throw new Error(`fold buttons ${JSON.stringify(info)}`);
  const [a, b] = info.buttons;
  if (a.top !== b.top) throw new Error(`fold buttons wrap at ${width} ${JSON.stringify(info)}`);
  if (a.overflow || b.overflow) throw new Error(`fold text overflow at ${width} ${JSON.stringify(info)}`);
  if (width === 224) await page.screenshot({ path: `${out}/TURN-109-sidebar-224-light-1280.png` });
  await page.close();
}
await side2.close();

const context = await browser.newContext();
const page = await openPage(context, 1280, 800);
measures.homeCardLight = await shot(page, 'TURN-109-home-card-light-1280.png');
checkFit(measures.homeCardLight, 1280);
await appearance(page, 'dark');
measures.homeCardDark = await shot(page, 'TURN-109-home-card-dark-1280.png');
checkFit(measures.homeCardDark, 1280);
await appearance(page, 'light');

await page.getByRole('button', { name: '목록', exact: true }).click();
await page.waitForTimeout(150);
measures.homeListLight = await shot(page, 'TURN-109-home-list-light-1280.png');
checkFit(measures.homeListLight, 1280);
await appearance(page, 'dark');
measures.homeListDark = await shot(page, 'TURN-109-home-list-dark-1280.png');
checkFit(measures.homeListDark, 1280);
await appearance(page, 'light');
await page.getByRole('button', { name: '카드', exact: true }).click();

await page.getByRole('button', { name: '시작하기' }).click();
await step(page, 'canvas');
await page.locator('#layout-tab-diagram').click();
await page.waitForTimeout(300);
await page.locator('[data-tree-id="PSH-01"]').click();
await page.waitForTimeout(200);
measures.actions = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('.prop-actions button')].map((b) => {
    const r = b.getBoundingClientRect();
    return {
      text: (b.textContent ?? '').replace(/\s+/g, ' ').trim(),
      w: Math.round(r.width),
      h: Math.round(r.height),
      top: Math.round(r.top),
      left: Math.round(r.left),
      right: Math.round(r.right),
      bottom: Math.round(r.bottom),
      overflow: b.scrollWidth > b.clientWidth + 1,
    };
  });
  return { buttons, panel: Math.round(document.querySelector('.prop-col')?.getBoundingClientRect().width ?? 0) };
});
const actBtns = measures.actions.buttons;
if (actBtns.some((b) => b.overflow || b.h !== 28)) throw new Error(`action buttons ${JSON.stringify(measures.actions)}`);
if (actBtns.length >= 2) {
  const overlap = actBtns[0].left < actBtns[1].right && actBtns[1].left < actBtns[0].right
    && actBtns[0].top < actBtns[1].bottom && actBtns[1].top < actBtns[0].bottom;
  if (overlap) throw new Error(`action buttons overlap ${JSON.stringify(measures.actions)}`);
}
measures.layoutLight = await shot(page, 'TURN-109-layout-light-1280.png');
checkFit(measures.layoutLight, 1280);
await appearance(page, 'dark');
measures.layoutDark = await shot(page, 'TURN-109-layout-dark-1280.png');
checkFit(measures.layoutDark, 1280);
await appearance(page, 'light');

await step(page, 'run');
await page.waitForTimeout(400);
measures.runButtons = await page.evaluate(() => {
  const bar = [...document.querySelectorAll('.ws-run > .toolbar.tool-pills > button')]
    .filter((b) => b.getClientRects().length > 0)
    .map((b) => Math.round(b.getBoundingClientRect().height));
  const revert = document.querySelector('.run-conditions > button');
  const r = revert?.getBoundingClientRect();
  return {
    bar,
    revert: revert ? {
      h: Math.round(r.height),
      w: Math.round(r.width),
      overflow: revert.scrollWidth > revert.clientWidth + 1,
      text: (revert.textContent ?? '').trim(),
    } : null,
  };
});
if (measures.runButtons.bar.some((h) => h !== 28)) throw new Error(`run bar ${JSON.stringify(measures.runButtons)}`);
if (!measures.runButtons.revert || measures.runButtons.revert.h !== 28 || measures.runButtons.revert.overflow) {
  throw new Error(`revert ${JSON.stringify(measures.runButtons)}`);
}
measures.runLight = await shot(page, 'TURN-109-run-light-1280.png');
checkFit(measures.runLight, 1280);
await appearance(page, 'dark');
measures.runDark = await shot(page, 'TURN-109-run-dark-1280.png');
checkFit(measures.runDark, 1280);
await appearance(page, 'light');

await page.getByRole('button', { name: '홈', exact: true }).click();
await page.waitForTimeout(200);
let count = await page.locator('[data-home-project]').count();
while (count < 8) {
  await page.locator('[data-home-new]').click();
  await page.getByRole('button', { name: '홈', exact: true }).click();
  await page.waitForTimeout(100);
  count = await page.locator('[data-home-project]').count();
}
measures.eight = await shot(page, 'TURN-109-home-eight-light-1280.png');
checkFit(measures.eight, 1280);
const longName = await page.evaluate(() => {
  const name = document.querySelector('.home-project-name');
  if (!name) return null;
  return { overflow: name.scrollWidth > name.clientWidth + 1, text: name.textContent };
});
measures.longName = longName;

await page.setViewportSize({ width: 1024, height: 800 });
await page.waitForTimeout(300);
measures.narrow = await shot(page, 'TURN-109-home-light-1024.png');
checkFit(measures.narrow, 1024);
const grid = await page.evaluate(() => {
  const el = document.querySelector('.home-project-grid');
  if (!el) return null;
  const cards = [...el.querySelectorAll('.home-project')].map((card) => {
    const r = card.getBoundingClientRect();
    return { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), overflow: card.scrollWidth > card.clientWidth + 1 };
  });
  return { scroll: el.scrollWidth > el.clientWidth + 1, cards };
});
measures.grid1024 = grid;
if (!grid || grid.scroll || grid.cards.some((c) => c.overflow)) throw new Error(`grid 1024 ${JSON.stringify(grid)}`);

await page.setViewportSize({ width: 1440, height: 800 });
await page.waitForTimeout(200);
const wide = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  scrollHeight: document.documentElement.scrollHeight,
}));
measures.wide = wide;
if (wide.scrollWidth !== 1440 || wide.scrollHeight !== 800) throw new Error(`1440 ${JSON.stringify(wide)}`);

console.log(JSON.stringify({ errors, measures }, null, 2));
await browser.close();
if (errors.length) process.exit(1);
