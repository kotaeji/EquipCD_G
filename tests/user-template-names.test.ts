import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_DRAG_PREFIX,
  templateDragToken,
  templateIdFromDrag,
  isUserTemplateDrag,
  normalizeTemplateName,
  templateNameKey,
  suggestTemplateName,
  templateSaveGate,
  SAVE_NEED_UNIT,
  SAVE_ONE_UNIT,
  STORAGE_UNAVAILABLE,
} from '../src/model/userTemplates';

describe('templateIdFromDrag and isUserTemplateDrag', () => {
  it('extracts id from valid token and matches isUserTemplateDrag', () => {
    expect(templateIdFromDrag(templateDragToken('abc'))).toBe('abc');
    expect(isUserTemplateDrag(templateDragToken('abc'))).toBe(true);
  });
  it('returns null for missing or bare prefix', () => {
    expect(templateIdFromDrag('no-prefix')).toBeNull();
    expect(templateIdFromDrag(TEMPLATE_DRAG_PREFIX)).toBeNull();
    expect(isUserTemplateDrag('no-prefix')).toBe(false);
    expect(isUserTemplateDrag(TEMPLATE_DRAG_PREFIX)).toBe(false);
  });
});

describe('normalizeTemplateName and templateNameKey', () => {
  it('trims and collapses whitespace to single space', () => {
    expect(normalizeTemplateName('  a  b  ')).toBe('a b');
  });
  it('templateNameKey is case-insensitive', () => {
    expect(templateNameKey('  My  Unit ')).toBe(templateNameKey('my unit'));
  });
});

describe('suggestTemplateName', () => {
  it('returns normalized base when not taken', () => {
    expect(suggestTemplateName('My Base', [])).toBe('My Base');
  });
  it('increments suffix when base is taken', () => {
    expect(suggestTemplateName('Base', ['Base'])).toBe('Base 2');
    expect(suggestTemplateName('Base', ['Base', 'Base 2'])).toBe('Base 3');
  });
  it('treats case/spaces differences as taken', () => {
    expect(suggestTemplateName('base', [' BASE '])).toBe('base 2');
  });
});

describe('templateSaveGate', () => {
  it('rejects when storage is false', () => {
    const res = templateSaveGate({ storage: false, selectedIds: [], unitIds: [] });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain(STORAGE_UNAVAILABLE);
  });
  it('accepts exactly one selected unit', () => {
    expect(templateSaveGate({ storage: true, selectedIds: ['u1'], unitIds: ['u1'] }).ok).toBe(true);
  });
  it('rejects two selected units', () => {
    const res = templateSaveGate({ storage: true, selectedIds: ['u1', 'u2'], unitIds: ['u1', 'u2'] });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain(SAVE_ONE_UNIT);
    expect(SAVE_NEED_UNIT).not.toBe(SAVE_ONE_UNIT);
    expect(SAVE_ONE_UNIT).not.toBe(STORAGE_UNAVAILABLE);
    expect(SAVE_NEED_UNIT).not.toBe(STORAGE_UNAVAILABLE);
  });
  it('rejects nothing selected or non-unit selected', () => {
    const res = templateSaveGate({ storage: true, selectedIds: [], unitIds: ['u1'] });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain(SAVE_NEED_UNIT);
    const other = templateSaveGate({ storage: true, selectedIds: ['x'], unitIds: ['u1'] });
    expect(other.ok).toBe(false);
    expect(other.reason).toContain(SAVE_NEED_UNIT);
  });
  it('rejects one unit plus one non-unit', () => {
    const res = templateSaveGate({ storage: true, selectedIds: ['u1', 'x'], unitIds: ['u1'] });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain(SAVE_NEED_UNIT);
  });
});
