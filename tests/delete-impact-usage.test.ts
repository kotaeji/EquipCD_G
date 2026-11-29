import { describe, expect, it } from 'vitest';
import type { Condition, Project } from '../src/model/types';
import {
  actionDeleteDetail, actionUsage, materialUsage, positionDeleteDetail, positionUsage,
  signalDeleteDetail, signalUsage, stepDeleteDetail, stepUsage, subSequenceDeleteDetail, usageText,
} from '../src/model/deleteImpact';

const sig = (signalId: string, equals = true): Condition => ({ kind: 'signal', signalId, equals });
const mt = (materialId: string): Condition => ({ kind: 'materialType', materialId });
const step = (id: string, actionId: string, entry: Condition[] = []) => ({ id, name: id, actionId, timeoutOverride: null, entry, origin: 'sample' });

const usageP = {
  actions: [
    { id: 'a1', targetPositionId: 'pos1' },
    { id: 'a2', targetPositionId: 'pos1' },
    { id: 'a3', targetPositionId: 'pos2' },
    { id: 'a4', targetPositionId: null },
  ],
  sequence: { steps: [step('s1', 'a1'), step('s2', 'a1'), step('s3', 'a2')] },
  substationSequences: [
    { id: 'q1', steps: [step('q1s1', 'a1')] },
    { id: 'q2', steps: [] },
  ],
} as unknown as Project;
const bare = { actions: [], sequence: { steps: [] } } as unknown as Project;

const signalP = {
  actions: [
    { id: 'a1', commandSignalId: 'sigA', completeSignalId: 'sigA', pre: [sig('sigA')], post: [sig('sigB', false)] },
    { id: 'a2', commandSignalId: 'sigC', completeSignalId: 'sigB', pre: [], post: [] },
  ],
  sequence: {
    steps: [step('s1', 'a1', [sig('sigA', false), { kind: 'materialState', state: 'x' }]), step('s2', 'a2'), step('s3', 'a2')],
    flow: [
      { kind: 'step', stepId: 's1' },
      { kind: 'branch', id: 'b1', name: 'b', cond: sig('sigA'), then: [{ kind: 'step', stepId: 's1' }], else: [], cases: [{ cond: sig('sigB'), body: [] }] },
      { kind: 'retry', id: 'r1', name: 'r', until: sig('sigA'), maxRetries: 1, body: [{ kind: 'step', stepId: 's2' }] },
    ],
  },
  substationSequences: [{ id: 'q1', steps: [step('q1s1', 'a2', [sig('sigA')])], flow: [{ kind: 'step', stepId: 'q1s1' }] }],
  connections: [
    { id: 'c1', kind: 'signal', from: { nodeId: 'd1', signalId: 'sigA' }, to: { nodeId: 'd2', signalId: 'sigB' } },
    { id: 'c2', kind: 'flow', from: { nodeId: 'u1' }, to: { nodeId: 'u2' } },
  ],
} as unknown as Project;

const full = {
  materials: [{ id: 'm1', name: 'Body' }, { id: 'm2', name: 'Cap' }],
  feedPattern: ['m1', 'm1', 'm2'],
  actions: [{ id: 'a1', pre: [mt('m1')], post: [mt('m2')] }],
  sequence: {
    steps: [step('s1', 'a1', [mt('m1')])],
    flow: [
      { kind: 'branch', id: 'b1', name: 'b', cond: mt('m1'), then: [], else: [], cases: [{ cond: mt('m2'), body: [] }] },
      { kind: 'retry', id: 'r1', name: 'r', until: mt('m1'), maxRetries: 1, body: [] },
      { kind: 'wait', id: 'w1', name: 'w', cond: mt('m1'), timeout: { value: 1, unit: 's', assumption: false } },
    ],
  },
  substationSequences: [{ id: 'q1', steps: [step('q1s1', 'a1', [mt('m2')])], flow: [] }],
  constraints: [
    { id: 'k1', rule: { form: 'allow', actionId: 'a1', conditions: [mt('m1')] } },
    { id: 'k2', rule: { form: 'mutex', actionId: 'a1', otherActionId: 'a1' } },
    { id: 'k3' },
  ],
} as unknown as Project;
const plain = (ids: string[]) => ({ materials: ids.map((id) => ({ id, name: id })), actions: [], sequence: { steps: [] }, constraints: [] }) as unknown as Project;

describe('usageText', () => {
  it('returns null for empty or zero parts', () => {
    expect(usageText({})).toBeNull();
    expect(usageText({ steps: 0, conditions: 0, actions: 0, connections: 0, flow: 0 })).toBeNull();
  });

  it('formats all parts in correct order and checks some', () => {
    const all = usageText({ steps: 1, conditions: 2, actions: 3, connections: 4, flow: 5 }) ?? '';
    expect(all.indexOf('단계 1')).toBeLessThan(all.indexOf('조건 2'));
    expect(all.indexOf('조건 2')).toBeLessThan(all.indexOf('Action 3'));
    expect(all.indexOf('Action 3')).toBeLessThan(all.indexOf('연결 4'));
    expect(all.indexOf('연결 4')).toBeLessThan(all.indexOf('흐름 5'));
    expect(all.indexOf('단계 1')).toBe(0);

    const some = usageText({ steps: 0, actions: 2 }) ?? '';
    expect(some).toContain('Action 2');
    expect(some).not.toContain('단계');
  });
});

describe('actionUsage', () => {
  it('returns correct step counts or null', () => {
    expect(actionUsage(usageP, 'a1')).toContain('단계 3');
    expect(actionUsage(usageP, 'a2')).toContain('단계 1');
    expect(actionUsage(usageP, 'a3')).toBeNull();
    expect(actionUsage(usageP, 'ghost')).toBeNull();
    expect(actionUsage(bare, 'a1')).toBeNull();
  });
});

describe('actionDeleteDetail', () => {
  it('returns null or prefixed detail string', () => {
    expect(actionDeleteDetail(usageP, 'a3')).toBeNull();
    const d = actionDeleteDetail(usageP, 'a1') ?? '';
    const prefix = actionUsage(usageP, 'a1') ?? 'x';
    expect(d.startsWith(prefix)).toBe(true);
    expect(d.length).toBeGreaterThan(prefix.length);
  });
});

describe('positionUsage', () => {
  it('returns step or action usage based on target position', () => {
    const used = positionUsage(usageP, 'pos1') ?? '';
    expect(used).toContain('단계 4');
    expect(used).not.toContain('Action');

    expect(positionUsage(usageP, 'pos2')).toContain('Action 1');
    expect(positionUsage(usageP, 'ghost')).toBeNull();
  });
});

describe('subSequenceDeleteDetail', () => {
  it('returns detail string or null based on steps', () => {
    expect(subSequenceDeleteDetail(usageP, 'q1')).toContain('단계 1');
    expect(subSequenceDeleteDetail(usageP, 'q2')).toBeNull();
    expect(subSequenceDeleteDetail(usageP, 'ghost')).toBeNull();
    expect(subSequenceDeleteDetail(bare, 'q1')).toBeNull();
  });
});

describe('signalUsage', () => {
  it('returns correct usage text for sigA', () => {
    const u = signalUsage(signalP, 'sigA') ?? '';
    expect(u).toContain('조건 5');
    expect(u).toContain('Action 1');
    expect(u).toContain('연결 1');
    expect(u.indexOf('조건 5')).toBeLessThan(u.indexOf('Action 1'));
    expect(u.indexOf('Action 1')).toBeLessThan(u.indexOf('연결 1'));
  });

  it('returns correct usage text for sigB', () => {
    const u = signalUsage(signalP, 'sigB') ?? '';
    expect(u).toContain('조건 2');
    expect(u).toContain('Action 1');
    expect(u).toContain('연결 1');
  });

  it('returns correct usage text for sigC', () => {
    const c = signalUsage(signalP, 'sigC') ?? '';
    expect(c).toContain('Action 1');
    expect(c).not.toContain('조건');
    expect(c).not.toContain('연결');
  });

  it('returns null for ghost signal', () => {
    expect(signalUsage(signalP, 'ghost')).toBeNull();
  });
});

describe('stepUsage', () => {
  it('returns correct usage text for s1', () => {
    const u = stepUsage(signalP, 's1') ?? '';
    expect(u).toContain('조건 2');
    expect(u).toContain('흐름 2');
  });

  it('returns correct usage text for s2', () => {
    const s2 = stepUsage(signalP, 's2') ?? '';
    expect(s2).toContain('흐름 1');
    expect(s2).not.toContain('조건');
  });

  it('returns correct usage text for q1s1', () => {
    const u = stepUsage(signalP, 'q1s1') ?? '';
    expect(u).toContain('조건 1');
    expect(u).toContain('흐름 1');
  });

  it('returns null for s3 and ghost step', () => {
    expect(stepUsage(signalP, 's3')).toBeNull();
    expect(stepUsage(signalP, 'ghost')).toBeNull();
  });
});

describe('materialUsage', () => {
  it('full m1 contains conditions and feed pattern in order', () => {
    const u1 = materialUsage(full, 'm1') ?? '';
    expect(u1).toContain('조건 6');
    expect(u1).toContain('투입 순서 2');
    expect(u1.indexOf('조건 6')).toBeLessThan(u1.indexOf('투입 순서 2'));
  });

  it('full m2 contains conditions and feed pattern', () => {
    const u2 = materialUsage(full, 'm2') ?? '';
    expect(u2).toContain('조건 3');
    expect(u2).toContain('투입 순서 1');
  });

  it('full ghost is null', () => {
    expect(materialUsage(full, 'ghost')).toBeNull();
  });

  it('plain m1 contains feed pattern but no conditions', () => {
    const d = materialUsage(plain(['m1', 'm2']), 'm1') ?? '';
    expect(d).toContain('투입 순서 1');
    expect(d).not.toContain('조건');
  });

  it('plain single m1 is null', () => {
    expect(materialUsage(plain(['m1']), 'm1')).toBeNull();
  });
});

describe('signalDeleteDetail', () => {
  it('returns detail for used signals and null for unused', () => {
    for (const id of ['sigA', 'sigB', 'sigC']) {
      const u = signalUsage(signalP, id) ?? '';
      expect(u).not.toBe('');
      const d = signalDeleteDetail(signalP, id);
      expect(d).not.toBeNull();
      if (d !== null) {
        expect(d.startsWith(u)).toBe(true);
        expect(d.length > u.length).toBe(true);
      }
    }
    expect(signalDeleteDetail(signalP, 'ghost')).toBeNull();
  });
});

describe('positionDeleteDetail', () => {
  it('returns detail for used positions and null for unused', () => {
    for (const id of ['pos1', 'pos2']) {
      const u = positionUsage(usageP, id) ?? '';
      expect(u).not.toBe('');
      const d = positionDeleteDetail(usageP, id);
      expect(d).not.toBeNull();
      if (d !== null) {
        expect(d.startsWith(u)).toBe(true);
        expect(d.length > u.length).toBe(true);
      }
    }
    expect(positionDeleteDetail(usageP, 'ghost')).toBeNull();
  });
});

describe('stepDeleteDetail', () => {
  it('returns detail for used steps and null for unused', () => {
    for (const id of ['s1', 's2', 'q1s1']) {
      const u = stepUsage(signalP, id) ?? '';
      expect(u).not.toBe('');
      const d = stepDeleteDetail(signalP, id);
      expect(d).not.toBeNull();
      if (d !== null) {
        expect(d.startsWith(u)).toBe(true);
        expect(d.length > u.length).toBe(true);
      }
    }
    expect(stepDeleteDetail(signalP, 's3')).toBeNull();
    expect(stepDeleteDetail(signalP, 'ghost')).toBeNull();
  });
});

describe('delete detail sentences', () => {
  it('suffixes after usage text are distinct for the three functions', () => {
    const sigU = signalUsage(signalP, 'sigA') ?? '';
    expect(sigU).not.toBe('');
    const sigD = signalDeleteDetail(signalP, 'sigA') ?? '';

    const posU = positionUsage(usageP, 'pos1') ?? '';
    expect(posU).not.toBe('');
    const posD = positionDeleteDetail(usageP, 'pos1') ?? '';

    const stepU = stepUsage(signalP, 's1') ?? '';
    expect(stepU).not.toBe('');
    const stepD = stepDeleteDetail(signalP, 's1') ?? '';

    const suffixes = new Set([sigD.slice(sigU.length), posD.slice(posU.length), stepD.slice(stepU.length)]);
    expect(suffixes.size).toBe(3);
  });
});
