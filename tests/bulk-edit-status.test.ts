import { describe, expect, it } from 'vitest';
import type { Quantity } from '../src/model/types';
import { quantityStatus, formatSeconds, statusLine } from '../src/model/bulkEdit';

const q = (value: number | null, assumption: boolean): Quantity => ({ value, unit: 's', assumption });

describe('quantityStatus', () => {
  it('returns unset for null values regardless of assumption', () => {
    expect(quantityStatus(q(null, true))).toBe('unset');
    expect(quantityStatus(q(null, false))).toBe('unset');
  });

  it('returns assumed or confirmed based on assumption flag for non-null values', () => {
    expect(quantityStatus(q(1.5, true))).toBe('assumed');
    expect(quantityStatus(q(1.5, false))).toBe('confirmed');
    expect(quantityStatus(q(0, true))).toBe('assumed');
    expect(quantityStatus(q(0, false))).toBe('confirmed');
  });
});

describe('formatSeconds', () => {
  it('formats null as 미정 and numbers correctly including zero variants', () => {
    expect(formatSeconds(null)).toBe('미정');
    expect(formatSeconds(1.5)).toBe('1.5 s');
    expect(formatSeconds(0)).toBe('0 s');
    expect(formatSeconds(-0)).toBe('0 s');
  });
});

describe('statusLine', () => {
  it('produces distinct strings for identical valid statuses', () => {
    const a = statusLine(q(1, true), q(1, true));
    const c = statusLine(q(1, false), q(1, false));
    const u = statusLine(q(null, false), q(null, false));
    expect(a).not.toBe(c);
    expect(a).not.toBe(u);
    expect(c).not.toBe(u);
  });

  it('handles mixed assumption and unset correctly', () => {
    const mixed = statusLine(q(1, true), q(null, false));
    expect(mixed).toContain('가정');
    expect(mixed).toContain('미정');
    expect(mixed.indexOf('동작')).toBeLessThan(mixed.indexOf('타임아웃'));
    expect(mixed.indexOf('가정')).toBeLessThan(mixed.indexOf('미정'));
  });

  it('handles swapped mixed statuses correctly', () => {
    const swapped = statusLine(q(null, false), q(1, true));
    expect(swapped.indexOf('미정')).toBeLessThan(swapped.indexOf('가정'));
  });

  it('contains 확인 for confirmed statuses', () => {
    expect(statusLine(q(1, false), q(1, false))).toContain('확인');
  });
});
