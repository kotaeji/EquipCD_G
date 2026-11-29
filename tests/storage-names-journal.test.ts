import { describe, expect, it } from 'vitest';
import { validateName, parseRegistry, NAME_MAX } from '../src/storage/workspaces';
import { hashText, parseJournal } from '../src/storage/txn';

interface Op { key: string; before: string | null; beforeHash: string | null; after: string | null }
const AT = '2026-11-28T10:00:00.000Z';
const sumOf = (ops: Op[]) => hashText(JSON.stringify([1, AT, 'save', ops.map((o) => [o.key, o.before, o.beforeHash, o.after])]));
const journalText = (ops: Op[], extra: Record<string, unknown> = {}) => JSON.stringify({ v: 1, at: AT, label: 'save', ops, sum: sumOf(ops), ...extra });
const goodOp: Op = { key: 'ecd.v1.index', before: 'old', beforeHash: hashText('old'), after: hashText('new') };

const goodWs = { id: 'ws-default', name: 'Main', projectIds: ['p1'] };
const registryText = (patch: Record<string, unknown> = {}) => JSON.stringify({ formatVersion: 1, activeId: 'ws-default', workspaces: [goodWs], ...patch });

describe('validateName', () => {
  it('returns reason containing 공백 for whitespace-only name', () => {
    expect(validateName('   ', [])).toContain('공백');
  });

  it('returns reason containing 자 이하 for too long name', () => {
    expect(validateName('a'.repeat(NAME_MAX), [])).toBeNull();
    expect(validateName('a'.repeat(NAME_MAX + 1), [])).toContain('자 이하');
  });

  it('returns reason containing 이미 있습니다 for duplicate normalized name', () => {
    expect(validateName(' line  A ', ['Line a'])).toContain('이미 있습니다');
  });

  it('returns null for unique valid name', () => {
    expect(validateName('Line B', ['Line A'])).toBeNull();
  });
});

describe('parseRegistry', () => {
  it('returns null for missing or broken text', () => {
    expect(parseRegistry(null)).toBeNull();
    expect(parseRegistry('{broken')).toBeNull();
  });

  it('returns null when one field of an otherwise valid registry is wrong', () => {
    expect(parseRegistry(registryText())).not.toBeNull();
    expect(parseRegistry(registryText({ formatVersion: 2 }))).toBeNull();
    expect(parseRegistry(registryText({ workspaces: [] }))).toBeNull();
    expect(parseRegistry(registryText({ workspaces: [goodWs, { ...goodWs, name: 'Other' }] }))).toBeNull();
    expect(parseRegistry(registryText({ workspaces: [{ ...goodWs, name: '  ' }] }))).toBeNull();
    expect(parseRegistry(registryText({ workspaces: [{ ...goodWs, projectIds: [1] }] }))).toBeNull();
  });

  it('returns parsed object for valid registry', () => {
    const result = parseRegistry(registryText())!;
    expect(result.activeId).toBe('ws-default');
    expect(result.workspaces[0].id).toBe('ws-default');
    expect(result.workspaces[0].name).toBe('Main');
    expect(result.workspaces[0].projectIds).toEqual(['p1']);
    expect(result.workspaces[0].createdAt).toBe('');
    expect(result.workspaces[0].updatedAt).toBe('');
  });
});

describe('hashText', () => {
  it('same text gives same value and differs for different text', () => {
    expect(hashText('a')).toBe(hashText('a'));
    expect(hashText('a')).not.toBe(hashText('b'));
  });

  it('result matches expected format and empty string starts with 0:', () => {
    const h = hashText('test');
    expect(h).toMatch(/^\d+:[0-9a-f]+$/);
    expect(hashText('')).toMatch(/^0:/);
  });
});

describe('parseJournal', () => {
  it('valid journal returns non-null with correct key', () => {
    const result = parseJournal(journalText([goodOp]));
    expect(result).not.toBeNull();
    expect(result!.ops[0].key).toBe('ecd.v1.index');
  });

  it('invalid journals return null', () => {
    expect(parseJournal('{broken')).toBeNull();
    expect(parseJournal(journalText([goodOp], { extra: 1 }))).toBeNull();
    expect(parseJournal(journalText([{ ...goodOp, key: 'other.key' }]))).toBeNull();
    expect(parseJournal(journalText([goodOp, goodOp]))).toBeNull();
    expect(parseJournal(journalText([{ ...goodOp, beforeHash: hashText('different') }]))).toBeNull();
    expect(parseJournal(journalText([goodOp], { sum: '0:0' }))).toBeNull();
    const emptyOps: Op[] = [];
    expect(parseJournal(journalText(emptyOps))).toBeNull();
  });
});
