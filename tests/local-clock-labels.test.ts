import { describe, expect, it } from 'vitest';
import { utcOffsetLabel, clockIso } from '../src/ui/localClock';

describe('utcOffsetLabel', () => {
  it('returns correct UTC offset labels for various minute offsets', () => {
    expect(utcOffsetLabel(0)).toBe('(UTC)');
    expect(utcOffsetLabel(540)).toBe('(UTC+9)');
    expect(utcOffsetLabel(-300)).toBe('(UTC-5)');
    expect(utcOffsetLabel(330)).toBe('(UTC+5:30)');
    expect(utcOffsetLabel(-570)).toBe('(UTC-9:30)');
    expect(utcOffsetLabel(345)).toBe('(UTC+5:45)');
  });
});

describe('clockIso', () => {
  it('keeps a string as written, even an unreadable one', () => {
    expect(clockIso('2026-11-28T10:00:00.000Z')).toBe('2026-11-28T10:00:00.000Z');
    expect(clockIso('not a date')).toBe('not a date');
    expect(clockIso('')).toBe('');
  });

  it('returns ISO text for a Date or a number and empty text for a missing or invalid instant', () => {
    expect(clockIso(new Date('2026-11-28T10:00:00.000Z'))).toBe('2026-11-28T10:00:00.000Z');
    expect(clockIso(Date.UTC(2026, 10, 28, 10, 0, 0))).toBe('2026-11-28T10:00:00.000Z');
    expect(clockIso(null)).toBe('');
    expect(clockIso(undefined)).toBe('');
    expect(clockIso(new Date(Number.NaN))).toBe('');
  });
});
