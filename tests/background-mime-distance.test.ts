import { describe, expect, it } from 'vitest';
import { normalizeImageMime, pixelDistance } from '../src/model/background';

describe('normalizeImageMime', () => {
  it('normalizes type case and aliases jpg to jpeg', () => {
    expect(normalizeImageMime('image/png')).toBe('image/png');
    expect(normalizeImageMime('IMAGE/PNG')).toBe('image/png');
    expect(normalizeImageMime('image/jpg')).toBe('image/jpeg');
    expect(normalizeImageMime('image/jpeg')).toBe('image/jpeg');
    expect(normalizeImageMime('IMAGE/JPEG')).toBe('image/jpeg');
  });

  it('falls back to extension case insensitively', () => {
    expect(normalizeImageMime('', 'a.PNG')).toBe('image/png');
    expect(normalizeImageMime('', 'b.jpg')).toBe('image/jpeg');
    expect(normalizeImageMime('', 'c.JPEG')).toBe('image/jpeg');
  });

  it('prioritizes type over extension', () => {
    expect(normalizeImageMime('image/gif', 'x.png')).toBe('image/gif');
  });

  it('returns empty string for missing or unsupported types', () => {
    expect(normalizeImageMime('', '')).toBe('');
    expect(normalizeImageMime('', 'noext')).toBe('');
    expect(normalizeImageMime('', 'doc.pdf')).toBe('');
  });
});

describe('pixelDistance', () => {
  it('calculates distance correctly for given points', () => {
    expect(pixelDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(pixelDistance({ x: -1, y: -1 }, { x: 2, y: 3 })).toBe(5);
  });

  it('returns zero for identical points', () => {
    expect(pixelDistance({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe(0);
  });

  it('is symmetric when swapping points', () => {
    const dist = pixelDistance({ x: 1, y: 2 }, { x: 4, y: 6 });
    expect(pixelDistance({ x: 4, y: 6 }, { x: 1, y: 2 })).toBe(dist);
  });

  it('handles diagonal distance accurately', () => {
    expect(pixelDistance({ x: 0, y: 0 }, { x: 1, y: 1 })).toBeCloseTo(Math.SQRT2);
  });
});
