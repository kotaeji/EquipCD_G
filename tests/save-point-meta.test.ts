import { describe, expect, it } from 'vitest';
import {
  normalizeSavePointName,
  normalizeSavePointNote,
  validateSavePointName,
  validateSavePointNote,
  savePointMetaError,
  SAVE_POINT_NAME_MAX,
  SAVE_POINT_NOTE_MAX,
} from '../src/storage/savePoints';

describe('normalize functions', () => {
  it('trim and collapse whitespace', () => {
    expect(normalizeSavePointName('  a b c  ')).toBe('a b c');
    expect(normalizeSavePointNote('\t\n d e \n')).toBe('d e');
  });
});

describe('validateSavePointName', () => {
  it('whitespace-only, exactly MAX, MAX+1, and longer before normalization behave correctly', () => {
    expect(validateSavePointName('   ')).toContain('공백');
    expect(validateSavePointName('a'.repeat(SAVE_POINT_NAME_MAX))).toBeNull();
    expect(validateSavePointName('a'.repeat(SAVE_POINT_NAME_MAX + 1))).toContain('자 이하');
    expect(validateSavePointName(' ' + 'a'.repeat(SAVE_POINT_NAME_MAX) + ' ')).toBeNull();
  });
});

describe('validateSavePointNote', () => {
  it('empty and MAX chars return null, MAX+1 returns reason with 자 이하', () => {
    expect(validateSavePointNote('')).toBeNull();
    expect(validateSavePointNote('a'.repeat(SAVE_POINT_NOTE_MAX))).toBeNull();
    expect(validateSavePointNote('a'.repeat(SAVE_POINT_NOTE_MAX + 1))).toContain('자 이하');
  });
});

describe('savePointMetaError', () => {
  const validMeta = { id: 'sp-1', name: 'Before change', note: '', savedAt: '2026-11-28T10:00:00.000Z', revision: 3 };

  it('valid meta returns null', () => {
    expect(savePointMetaError(validMeta)).toBeNull();
  });

  it('id empty string returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, id: '' })).not.toBeNull();
  });

  it('id with space returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, id: 'has space' })).not.toBeNull();
  });

  it('id of 81 chars returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, id: 'a'.repeat(81) })).not.toBeNull();
  });

  it('name whitespace-only returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, name: '   ' })).not.toBeNull();
  });

  it('note of MAX+1 chars returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, note: 'a'.repeat(SAVE_POINT_NOTE_MAX + 1) })).not.toBeNull();
  });

  it('savedAt invalid date returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, savedAt: 'not a date' })).not.toBeNull();
  });

  it('revision NaN returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, revision: Number.NaN })).not.toBeNull();
  });

  it('revision Infinity returns non-null', () => {
    expect(savePointMetaError({ ...validMeta, revision: Number.POSITIVE_INFINITY })).not.toBeNull();
  });
});
