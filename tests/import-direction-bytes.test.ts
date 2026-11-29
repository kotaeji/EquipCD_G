import { describe, expect, it } from 'vitest';
import { parseDirection, roleLabel, COLUMN_ROLES } from '../src/import/columnMap';
import { decodeCsvBytes } from '../src/import/csvRead';

describe('parseDirection', () => {
  it('returns in for Korean and English variants', () => {
    expect(parseDirection('입력')).toBe('in');
    expect(parseDirection('in')).toBe('in');
    expect(parseDirection('DI')).toBe('in');
    expect(parseDirection('Input')).toBe('in');
    expect(parseDirection('i')).toBe('in');
  });

  it('returns out for Korean and English variants', () => {
    expect(parseDirection('출력')).toBe('out');
    expect(parseDirection('OUT')).toBe('out');
    expect(parseDirection('do')).toBe('out');
    expect(parseDirection('Output')).toBe('out');
    expect(parseDirection('o')).toBe('out');
  });

  it('ignores whitespace and case', () => {
    expect(parseDirection('  In  ')).toBe('in');
    expect(parseDirection('D I')).toBe('in');
    expect(parseDirection(' 출 력 ')).toBe('out');
  });

  it('returns null for invalid inputs', () => {
    expect(parseDirection('')).toBeNull();
    expect(parseDirection('   ')).toBeNull();
    expect(parseDirection('양방향')).toBeNull();
  });
});

describe('roleLabel', () => {
  it('maps every column role to its label', () => {
    expect(COLUMN_ROLES.length).toBeGreaterThan(0);
    for (const r of COLUMN_ROLES) {
      expect(roleLabel(r.role)).toBe(r.label);
    }
  });
});

describe('decodeCsvBytes', () => {
  it('decodes valid UTF-8 text and strips BOM', () => {
    const bytes = new TextEncoder().encode('이름,값\nA,1');
    expect(decodeCsvBytes(bytes)).toEqual({ ok: true, text: '이름,값\nA,1' });

    const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]);
    expect(decodeCsvBytes(bomBytes)).toEqual({ ok: true, text: '이름,값\nA,1' });
    expect(decodeCsvBytes(new Uint8Array([]))).toEqual({ ok: true, text: '' });
  });

  it('refuses UTF-16 BOMs, invalid UTF-8 bytes and NUL characters', () => {
    expect(decodeCsvBytes(new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toEqual({ ok: false });
    expect(decodeCsvBytes(new Uint8Array([0xfe, 0xff, 0x00, 0x41]))).toEqual({ ok: false });
    expect(decodeCsvBytes(new Uint8Array([0x41, 0xc3, 0x28]))).toEqual({ ok: false });
    expect(decodeCsvBytes(new Uint8Array([0x41, 0x00, 0x42]))).toEqual({ ok: false });
  });
});
