import { describe, expect, it } from 'vitest';
import type { Condition, Constraint, InterlockRule, Project } from '../src/model/types';
import {
  INTERLOCK_NO_RULE, applicableInterlocks, devicesOfRule, interlockNotices, interlockSummary,
  releaseBrokenInterlocks, ruleApplies,
} from '../src/model/interlock';

const k = (id: string, confirmation: string, rule?: InterlockRule, kind = 'interlock-candidate') => ({ id, kind, description: `desc ${id}`, relatedIds: [], confirmation, source: {}, rule }) as unknown as Constraint;
const allow = (actionId: string, conditions: Condition[] = []): InterlockRule => ({ form: 'allow', actionId, conditions });
const mutex = (actionId: string, otherActionId: string): InterlockRule => ({ form: 'mutex', actionId, otherActionId });
const later: InterlockRule = { form: 'undetermined', note: 'later' };
const sig = (signalId: string): Condition => ({ kind: 'signal', signalId, equals: true });
const base = {
  actions: [{ id: 'a1', name: 'Clamp', deviceId: 'd1' }, { id: 'a2', name: 'Lift', deviceId: 'd2' }, { id: 'a3', name: 'Push', deviceId: 'd1' }],
  signals: [{ id: 'sig1', name: 'S1', deviceId: 'd3' }, { id: 'sig2', name: 'S2', deviceId: 'd1' }],
  devices: [{ id: 'd1', name: 'D1' }, { id: 'd2', name: 'D2' }, { id: 'd3', name: 'D3' }, { id: 'd4', name: 'D4' }],
  units: [{ id: 'u1', name: 'U1' }],
  materials: [],
};
const withRules = (constraints: Constraint[]) => ({ ...base, constraints }) as unknown as Project;
const make = () => withRules([
  k('m1', 'confirmed', mutex('a1', 'a2')),
  k('m2', 'confirmed', mutex('a2', 'a3')),
  k('al1', 'confirmed', allow('a1', [sig('sig1')])),
  k('al2', 'confirmed', allow('a2', [{ kind: 'materialAt', unitId: 'u1' }])),
  k('al3', 'confirmed', allow('a3', [{ kind: 'materialHeldBy', deviceId: 'd4' }])),
  k('u1', 'confirmed', { form: 'undetermined', note: 'keep' }),
  k('n1', 'confirmed'),
]);
const forms = (p: Project) => p.constraints.map((c) => c.rule?.form ?? 'none');
const noteOf = (p: Project, id: string) => { const r = p.constraints.find((c) => c.id === id)?.rule; return r && r.form === 'undetermined' ? r.note : ''; };

describe('ruleApplies', () => {
  it('returns false for undefined and undetermined rules', () => {
    expect(ruleApplies(undefined)).toBe(false);
    expect(ruleApplies(later)).toBe(false);
  });

  it('returns true for allow and mutex rules', () => {
    expect(ruleApplies(allow('a1'))).toBe(true);
    expect(ruleApplies(mutex('a1', 'a2'))).toBe(true);
  });
});

describe('applicableInterlocks', () => {
  it('filters only confirmed allow and mutex rules in file order', () => {
    const p = withRules([k('k1', 'confirmed', allow('a1')), k('k2', 'unconfirmed', mutex('a2', 'a1')), k('k3', 'confirmed', later), k('k4', 'confirmed'), k('k5', 'confirmed', mutex('a1', 'a2')), k('k6', 'rejected', allow('a2'))]);
    expect(applicableInterlocks(p).map((x) => x.id)).toEqual(['k1', 'k5']);
  });
});

describe('interlockSummary', () => {
  it('handles no rule, undetermined, mutex, allow with conditions, and empty allow', () => {
    const p = withRules([]);
    const noRule = interlockSummary(p, k('k1', 'confirmed'));
    expect(noRule).toContain('규칙 없음');

    const undet = interlockSummary(p, k('k2', 'confirmed', later));
    expect(undet).toContain('later');

    const mx = interlockSummary(p, k('k3', 'confirmed', mutex('a1', 'a2')));
    expect(mx).toContain('Clamp');
    expect(mx).toContain('Lift');

    const al = interlockSummary(p, k('k4', 'confirmed', allow('a1', [{ kind: 'materialState', state: 'ready' }])));
    expect(al).toContain('Clamp');
    expect(al).toContain('ready');
    expect(al).not.toContain('조건 없음');

    const empty = interlockSummary(p, k('k5', 'confirmed', allow('a3')));
    expect(empty).toContain('Push');
    expect(empty).toContain('조건 없음');

    expect(new Set([noRule, undet, mx, al]).size).toBe(4);
  });

  it('handles ghost actions correctly', () => {
    const p = withRules([]);
    expect(interlockSummary(p, k('k6', 'confirmed', allow('ghost')))).toContain('ghost');
    expect(interlockSummary(p, k('k7', 'confirmed', mutex('a1', 'ghost2')))).toContain('ghost2');
  });
});

describe('devicesOfRule', () => {
  it('returns empty array for undetermined rule', () => {
    const p = withRules([]);
    expect(devicesOfRule(p, later)).toEqual([]);
  });

  it('returns devices for mutex a1 and a2', () => {
    const p = withRules([]);
    expect(devicesOfRule(p, mutex('a1', 'a2'))).toEqual(['d1', 'd2']);
  });

  it('returns shared device for mutex a1 and a3', () => {
    const p = withRules([]);
    expect(devicesOfRule(p, mutex('a1', 'a3'))).toEqual(['d1']);
  });

  it('returns devices for allow with conditions', () => {
    const p = withRules([]);
    expect(
      devicesOfRule(p, allow('a1', [sig('sig1'), sig('sig2'), { kind: 'materialHeldBy', deviceId: 'd4' }, { kind: 'materialHeldBy', deviceId: null }, { kind: 'materialAt', unitId: 'u1' }]))
    ).toEqual(['d1', 'd3', 'd4']);
  });

  it('returns empty array for ghost actions', () => {
    const p = withRules([]);
    expect(devicesOfRule(p, allow('ghost', [sig('ghostSig')]))).toEqual([]);
  });
});

describe('interlockNotices', () => {
  it('returns correct notices for mixed constraints', () => {
    const p = withRules([k('k1', 'confirmed'), k('k2', 'confirmed', later), k('k3', 'confirmed', allow('a1')), k('k4', 'unconfirmed'), k('k5', 'confirmed', undefined, 'premise')]);
    const notes = interlockNotices(p);
    expect(notes.map((n) => n.code)).toEqual(['INTERLOCK_NO_RULE', 'INTERLOCK_UNDETERMINED']);
    expect(notes.map((n) => n.objectId)).toEqual(['k1', 'k2']);
    expect(notes.every((n) => n.severity === 'warning')).toBe(true);
    expect(notes[0].message).toContain(INTERLOCK_NO_RULE);
    expect(notes[0].message).toContain('k1');
    expect(notes[1].message).toContain('later');
    expect(notes[0].id).not.toBe(notes[1].id);
  });

  it('returns empty array for project with no constraints', () => {
    const p = withRules([]);
    expect(interlockNotices(p)).toEqual([]);
  });
});

describe('releaseBrokenInterlocks', () => {
  it('unchanged with empty gone', () => {
    const p = make();
    releaseBrokenInterlocks(p, {});
    expect(forms(p)).toEqual(['mutex', 'mutex', 'allow', 'allow', 'allow', 'undetermined', 'none']);
  });

  it('removes rules referencing deleted action a1', () => {
    const p = make();
    releaseBrokenInterlocks(p, { actionIds: new Set(['a1']) });
    expect(forms(p)).toEqual(['undetermined', 'mutex', 'undetermined', 'allow', 'allow', 'undetermined', 'none']);
    expect(noteOf(p, 'u1')).toBe('keep');
  });

  it('removes rules referencing deleted action a3', () => {
    const p = make();
    releaseBrokenInterlocks(p, { actionIds: new Set(['a3']) });
    expect(forms(p)).toEqual(['mutex', 'undetermined', 'allow', 'allow', 'undetermined', 'undetermined', 'none']);
  });

  it('removes rules referencing deleted signal sig1', () => {
    const p = make();
    releaseBrokenInterlocks(p, { signalIds: new Set(['sig1']) });
    expect(forms(p)).toEqual(['mutex', 'mutex', 'undetermined', 'allow', 'allow', 'undetermined', 'none']);
  });

  it('removes rules referencing deleted unit u1', () => {
    const p = make();
    releaseBrokenInterlocks(p, { unitIds: new Set(['u1']) });
    expect(forms(p)).toEqual(['mutex', 'mutex', 'allow', 'undetermined', 'allow', 'undetermined', 'none']);
  });

  it('removes rules referencing deleted device d4', () => {
    const p = make();
    releaseBrokenInterlocks(p, { deviceIds: new Set(['d4']) });
    expect(forms(p)).toEqual(['mutex', 'mutex', 'allow', 'allow', 'undetermined', 'undetermined', 'none']);
  });

  it('unchanged with non-missing ids', () => {
    const p = make();
    releaseBrokenInterlocks(p, { signalIds: new Set(['other']), actionIds: new Set(['zzz']) });
    expect(forms(p)).toEqual(['mutex', 'mutex', 'allow', 'allow', 'allow', 'undetermined', 'none']);
  });

  it('notes differ by cause', () => {
    const byAction = make();
    releaseBrokenInterlocks(byAction, { actionIds: new Set(['a1']) });
    const byCond = make();
    releaseBrokenInterlocks(byCond, { signalIds: new Set(['sig1']) });
    expect(noteOf(byAction, 'al1')).not.toBe('');
    expect(noteOf(byCond, 'al1')).not.toBe('');
    expect(noteOf(byAction, 'al1')).not.toBe(noteOf(byCond, 'al1'));
  });
});
