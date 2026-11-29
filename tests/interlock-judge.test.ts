import { describe, expect, it } from 'vitest';
import type { Condition, Constraint, InterlockRule, Project } from '../src/model/types';
import { judgeInterlock } from '../src/runtime/interlock';

const k = (id: string, confirmation: string, rule?: InterlockRule) => ({ id, kind: 'interlock-candidate', description: `desc ${id}`, relatedIds: [], confirmation, source: {}, rule }) as unknown as Constraint;
const allow = (actionId: string, conditions: Condition[]): InterlockRule => ({ form: 'allow', actionId, conditions });
const mutex = (actionId: string, otherActionId: string): InterlockRule => ({ form: 'mutex', actionId, otherActionId });
const good = (signalId: string): Condition => ({ kind: 'signal', signalId, equals: true });
const bad = (signalId: string): Condition => ({ kind: 'signal', signalId, equals: false });
const build = (constraints: Constraint[]) => ({
  actions: [{ id: 'a1', name: 'Clamp', deviceId: 'd1', unitId: 'uX' }, { id: 'a2', name: 'Lift', deviceId: 'd2', unitId: 'u2' }],
  devices: [{ id: 'd1', unitId: 'u1' }, { id: 'd2', unitId: 'u2' }],
  constraints,
}) as unknown as Project;
const judge = (p: Project, active: string[] = [], concurrent = false) => {
  const seen: string[] = [];
  const gate = judgeInterlock(p, 'a1', 'Step 1', active, concurrent,
    (c) => { const id = c.kind === 'signal' ? c.signalId : '?'; seen.push(id); return { ok: c.kind === 'signal' && c.equals, why: `why:${id}`, sensor: false }; },
    (r) => r.why);
  return { gate, seen };
};

describe('judgeInterlock', () => {
  it('no rules returns go', () => {
    const r = judge(build([]));
    expect(r.gate).toEqual({ kind: 'go' });
  });

  it('allow all ok returns go and sees conditions', () => {
    const r = judge(build([k('k1', 'confirmed', allow('a1', [good('x'), good('y')]))]));
    expect(r.gate.kind).toBe('go');
    expect(r.seen).toEqual(['x', 'y']);
  });

  it('allow fails returns block with correct reason', () => {
    const r = judge(build([k('k1', 'confirmed', allow('a1', [good('x'), bad('b1'), bad('b2')]))]));
    expect(r.gate.kind).toBe('block');
    if (r.gate.kind === 'block') {
      expect(r.gate.hit.interlockId).toBe('k1');
      expect(r.gate.hit.stepName).toBe('Step 1');
      expect(r.gate.hit.reason).toContain('why:b1');
      expect(r.gate.hit.reason).toContain('why:b2');
      expect(r.gate.hit.reason).not.toContain('why:x');
      expect(r.gate.hit.message).toContain('k1');
    }
    expect(r.seen).toEqual(['x', 'b1', 'b2']);
  });

  it('ignored rules return go', () => {
    const r1 = judge(build([k('k1', 'unconfirmed', allow('a1', [bad('b1')]))]));
    expect(r1.gate.kind).toBe('go');
    const r2 = judge(build([k('k1', 'confirmed', allow('a2', [bad('b1')]))]));
    expect(r2.gate.kind).toBe('go');
  });

  it('mutex not active returns go', () => {
    const r = judge(build([k('k1', 'confirmed', mutex('a1', 'a2'))]), []);
    expect(r.gate.kind).toBe('go');
  });

  it('mutex active not concurrent returns block', () => {
    const r = judge(build([k('k1', 'confirmed', mutex('a1', 'a2'))]), ['a2'], false);
    expect(r.gate.kind).toBe('block');
    if (r.gate.kind === 'block') {
      expect(r.gate.hit.interlockId).toBe('k1');
      expect(r.gate.hit.reason).toContain('Lift');
    }
  });

  it('mutex active concurrent returns wait', () => {
    const r = judge(build([k('k1', 'confirmed', mutex('a1', 'a2'))]), ['a2'], true);
    expect(r.gate.kind).toBe('wait');
    if (r.gate.kind === 'wait') {
      expect(r.gate.wait.interlockId).toBe('k1');
      expect(r.gate.wait.otherActionId).toBe('a2');
      expect(r.gate.wait.unitId).toBe('u1');
    }
  });

  it('order allow wins over mutex and first failing allow', () => {
    const r = judge(build([k('k1', 'confirmed', mutex('a1', 'a2')), k('k2', 'confirmed', allow('a1', [bad('b1')]))]), ['a2'], true);
    expect(r.gate.kind).toBe('block');
    if (r.gate.kind === 'block') {
      expect(r.gate.hit.interlockId).toBe('k2');
    }
    const r2 = judge(build([k('k1', 'confirmed', allow('a1', [bad('b1')])), k('k2', 'confirmed', allow('a1', [bad('b2')]))]));
    expect(r2.gate.kind).toBe('block');
    if (r2.gate.kind === 'block') {
      expect(r2.gate.hit.interlockId).toBe('k1');
    }
  });
});
