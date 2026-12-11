// Lists every Korean text the screen passes to t() / tr(), and the word tables whose values are translated at use.
// `node scripts/i18n-keys.mjs` prints the keys that have no English entry yet.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CALL = /\bt(?:r)?\(\s*'((?:[^'\\]|\\.)*)'/g;
/** Module-level tables like `const STATUS_WORD: Record<…> = { open: '접수', … }` whose values go through t() where shown. */
const TABLE = /^(?:export )?const [A-Z_]+: Record<[^=]+= \{(.*)\};$/;
const VALUE = /'((?:[^'\\]|\\.)*[가-힣](?:[^'\\]|\\.)*)'/g;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(name) ? [p] : [];
  });
}

export function collectKeys(root = 'src') {
  const keys = new Set();
  for (const file of walk(root)) {
    if (file.endsWith('i18n-en.ts')) continue;
    const text = readFileSync(file, 'utf8');
    if (!/from '(?:\.\.?\/)+i18n'/.test(text)) continue;
    for (const m of text.matchAll(CALL)) if (/[가-힣]/.test(m[1])) keys.add(m[1].replace(/\\'/g, "'"));
    for (const line of text.split('\n')) {
      const table = TABLE.exec(line);
      if (table) for (const v of table[1].matchAll(VALUE)) keys.add(v[1].replace(/\\'/g, "'"));
    }
  }
  return [...keys];
}

if (process.argv[1] && process.argv[1].endsWith('i18n-keys.mjs')) {
  const { EN } = await import('../src/ui/i18n-en.ts').catch(() => ({ EN: {} }));
  const missing = collectKeys().filter((k) => !(k in EN));
  console.log(missing.map((k) => JSON.stringify(k)).join('\n'));
  console.error(`${missing.length} missing`);
}
