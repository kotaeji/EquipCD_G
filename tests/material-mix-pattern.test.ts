import { describe, expect, it } from 'vitest';
import type { Project } from '../src/model/types';
import {
  countsOfCycle, feedCycle, feedMaterialAt, feedMaterialIds, mixActive, nextMark,
  parsePatternText, patternFromCounts, patternText, pieceHead,
} from '../src/model/materialMix';

interface Def { id: string; name: string; mark?: string; feedCount?: number }
const mk = (materials: Def[], feedPattern?: string[]) => ({ materials, feedPattern }) as unknown as Project;
const body: Def = { id: 'm1', name: 'Body' };
const cap: Def = { id: 'm2', name: 'Cap' };
const label: Def = { id: 'm3', name: 'Label', mark: 'L' };
const none = mk([]);
const one = mk([body]);
const two = mk([body, cap]);
const mixed = mk([body, cap], ['m1', 'm1', 'm2']);
const three = mk([body, cap, label], ['m1', 'm1', 'm3']);

describe('mixActive', () => {
  it('returns false for none and one', () => {
    expect(mixActive(none)).toBe(false);
    expect(mixActive(one)).toBe(false);
  });
  it('returns true for two', () => {
    expect(mixActive(two)).toBe(true);
  });
});

describe('feedCycle', () => {
  it('returns empty array for one', () => {
    expect(feedCycle(one)).toEqual([]);
  });
  it('returns material ids for two and mixed', () => {
    expect(feedCycle(two)).toEqual(['m1', 'm2']);
    expect(feedCycle(mixed)).toEqual(['m1', 'm1', 'm2']);
  });
  it('filters ghost ids from pattern', () => {
    expect(feedCycle(mk([body, cap], ['m1', 'ghost', 'm2']))).toEqual(['m1', 'm2']);
    expect(feedCycle(mk([body, cap], ['ghost']))).toEqual(['m1', 'm2']);
  });
});

describe('feedMaterialAt', () => {
  it('returns undefined for none', () => {
    expect(feedMaterialAt(none, 0)).toBeUndefined();
  });
  it('returns first material for one at various indices', () => {
    expect(feedMaterialAt(one, 0)?.id).toBe('m1');
    expect(feedMaterialAt(one, 5)?.id).toBe('m1');
  });
  it('cycles correctly for mixed', () => {
    const ids = [0, 1, 2, 3, 4, 5].map((i) => feedMaterialAt(mixed, i)?.id);
    expect(ids).toEqual(['m1', 'm1', 'm2', 'm1', 'm1', 'm2']);
  });
});

describe('feedMaterialIds', () => {
  it('returns correct ids for mixed with count 4 and 0', () => {
    expect(feedMaterialIds(mixed, 4)).toEqual(['m1', 'm1', 'm2', 'm1']);
    expect(feedMaterialIds(mixed, 0)).toEqual([]);
  });
  it('uses default feedCount of 1 for mixed', () => {
    expect(feedMaterialIds(mixed)).toEqual(['m1']);
  });
  it('handles custom feedCount and pattern', () => {
    const p = mk([{ ...body, feedCount: 3 }, cap], ['m2', 'm1']);
    expect(feedMaterialIds(p)).toEqual(['m2', 'm1', 'm2']);
  });
  it('returns empty array for none with count 3', () => {
    expect(feedMaterialIds(none, 3)).toEqual([]);
  });
});

describe('patternText', () => {
  it('returns correct marks for one, two, and three materials', () => {
    expect(patternText(one)).toBe('');
    expect(patternText(two)).toBe('A, B');
    expect(patternText(three)).toBe('A, A, L');
  });
});

describe('parsePatternText success', () => {
  it('parses marks, names, and ids correctly', () => {
    const r1 = parsePatternText(three, 'A, B, L');
    expect(r1).toEqual({ ok: true, ids: ['m1', 'm2', 'm3'] });

    const r2 = parsePatternText(three, 'Body Cap');
    expect(r2).toEqual({ ok: true, ids: ['m1', 'm2'] });

    const r3 = parsePatternText(three, 'm3，A');
    expect(r3).toEqual({ ok: true, ids: ['m3', 'm1'] });

    const r4 = parsePatternText(three, patternText(three));
    expect(r4.ok).toBe(true);
    if (r4.ok) {
      expect(r4.ids).toEqual(feedCycle(three));
    }
  });
});

describe('parsePatternText failure', () => {
  it('returns ok false for empty and whitespace inputs', () => {
    const e1 = parsePatternText(three, '');
    expect(e1.ok).toBe(false);
    const e2 = parsePatternText(three, '   ');
    expect(e2.ok).toBe(false);

    const bad = parsePatternText(three, 'A, X');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.reason).toContain('X');
    }
  });
});

describe('patternFromCounts', () => {
  it('builds cycle from counts correctly', () => {
    expect(patternFromCounts(three, { m1: 2, m3: 1 })).toEqual(['m1', 'm1', 'm3']);
    expect(patternFromCounts(three, {})).toEqual([]);
    expect(patternFromCounts(three, { m2: 1, ghost: 5 })).toEqual(['m2']);
  });
});

describe('countsOfCycle', () => {
  it('returns correct counts for three, two, and one', () => {
    expect(countsOfCycle(three)).toEqual({ m1: 2, m2: 0, m3: 1 });
    expect(countsOfCycle(two)).toEqual({ m1: 1, m2: 1 });
    expect(countsOfCycle(one)).toEqual({ m1: 0 });
    expect(patternFromCounts(three, countsOfCycle(three))).toEqual(['m1', 'm1', 'm3']);
  });
});

describe('nextMark', () => {
  it('returns correct next mark for various projects', () => {
    expect(nextMark(mk([]))).toBe('A');
    expect(nextMark(two)).toBe('C');
    expect(nextMark(three)).toBe('C');
    expect(nextMark(two, 'm1')).toBe('A');

    const six = mk([
      { id: 'x1', name: '1', mark: 'A' },
      { id: 'x2', name: '2', mark: 'B' },
      { id: 'x3', name: '3', mark: 'C' },
      { id: 'x4', name: '4', mark: 'D' },
      { id: 'x5', name: '5', mark: 'E' },
      { id: 'x6', name: '6', mark: 'F' }
    ]);
    expect(nextMark(six)).toBe('Z');
  });
});

describe('pieceHead', () => {
  it('returns correct lane and log prefix', () => {
    expect(pieceHead(one, 3, 'm1')).toBe('개체 3');
    const h = pieceHead(three, 2, 'm3');
    expect(h.startsWith('개체 2')).toBe(true);
    expect(h).toContain('L');
  });
});
