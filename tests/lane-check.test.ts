import { describe, expect, it } from 'vitest';
import type { Project } from '../src/model/types';
import { checkLanes } from '../src/model/laneCheck';
import type { LaneRef } from '../src/model/laneCheck';

const qty = (value: number | null) => ({ value, unit: 's', assumption: false });
const action = (id: string, deviceId: string, over: Record<string, unknown> = {}) => ({ id, name: id, deviceId, unitId: 'u1', kind: 'move', completeSignalId: 'sig', duration: qty(1), timeout: qty(2), pre: [], post: [], effect: {}, ...over });
const step = (id: string, actionId: string, over: Record<string, unknown> = {}) => ({ id, name: id, actionId, timeoutOverride: null, entry: [], origin: 'sample', ...over });
const lane = (id: string, steps: unknown[]) => ({ id, name: id, steps }) as unknown as LaneRef;
const project = (actions: unknown[]) => ({
  units: [{ id: 'u1', name: 'U1', capacity: { maxMaterials: qty(1) } }, { id: 'u2', name: 'U2', capacity: { maxMaterials: qty(null) } }],
  devices: [{ id: 'd1', name: 'D1', unitId: 'u1' }, { id: 'd2', name: 'D2', unitId: 'u1' }, { id: 'd3', name: 'D3', unitId: 'u2' }],
  actions,
}) as unknown as Project;
const codes = (p: Project, lanes: LaneRef[], unitId?: string) => checkLanes(p, lanes, unitId).blockers.map((b) => b.code);
const one = (a: unknown, s: unknown = step('s1', 'a1')) => codes(project([a]), [lane('L1', [s])]);
const two = (a1: unknown, a2: unknown) => checkLanes(project([a1, a2]), [lane('L1', [step('s1', 'a1')]), lane('L2', [step('s2', 'a2')])]);

describe('checkLanes', () => {
  it('Clean lanes and single action', () => {
    const r = checkLanes(project([action('a1', 'd1'), action('a2', 'd2')]), [lane('L1', [step('s1', 'a1')]), lane('L2', [step('s2', 'a2')])]);
    expect(r.blockers).toEqual([]);
    expect(r.usesMaterial).toBe(false);
    expect(one(action('a1', 'd1'))).toEqual([]);
  });

  it('NO_STEPS', () => {
    const r = checkLanes(project([]), [lane('L1', [])]);
    expect(r.blockers.map((b) => b.code)).toEqual(['NO_STEPS']);
    expect(r.blockers[0].objectId).toBe('L1');
    expect(r.blockers[0].severity).toBe('error');
  });

  it('NO_COMPLETE_SIGNAL', () => {
    expect(one(action('a1', 'd1', { completeSignalId: null }))).toEqual(['NO_COMPLETE_SIGNAL']);
    const r = checkLanes(project([action('a1', 'd1', { completeSignalId: null })]), [lane('L1', [step('s1', 'a1')])]);
    expect(r.blockers[0].objectId).toBe('s1');
  });

  it('DURATION_UNDEFINED', () => {
    expect(one(action('a1', 'd1', { duration: qty(null) }))).toEqual(['DURATION_UNDEFINED']);
  });

  it('TIMEOUT_UNDEFINED', () => {
    expect(one(action('a1', 'd1', { timeout: qty(null) }))).toEqual(['TIMEOUT_UNDEFINED']);
    expect(one(action('a1', 'd1', { timeout: qty(null) }), step('s1', 'a1', { timeoutOverride: qty(3) }))).toEqual([]);
    expect(one(action('a1', 'd1'), step('s1', 'a1', { timeoutOverride: qty(null) }))).toEqual(['TIMEOUT_UNDEFINED']);
  });

  it('CONDITION_UNDEFINED', () => {
    expect(one(action('a1', 'd1', { pre: [{ kind: 'undefined', note: 'tbd' }] }))).toEqual(['CONDITION_UNDEFINED']);
    expect(one(action('a1', 'd1'), step('s1', 'a1', { entry: [{ kind: 'undefined', note: 'tbd' }] }))).toEqual(['CONDITION_UNDEFINED']);
  });

  it('CAPACITY_UNDEFINED', () => {
    expect(one(action('a1', 'd1', { effect: { moveTo: 'u2' } }))).toEqual(['CAPACITY_UNDEFINED']);
    expect(one(action('a1', 'd1', { effect: { moveTo: 'u1' } }))).toEqual([]);
    expect(one(action('a1', 'd1', { effect: { moveTo: 'EXIT' } }))).toEqual([]);
  });
});

describe('checkLanes', () => {
  it('DEVICE_CONFLICT', () => {
    const r = two(action('a1', 'd1'), action('a2', 'd1'));
    expect(r.blockers.map((b) => b.code)).toEqual(['DEVICE_CONFLICT']);
    expect(r.blockers[0].objectId).toBe('d1');
    expect(r.blockers[0].message).toContain('L1');
    expect(r.blockers[0].message).toContain('L2');
  });

  it('SHARED_MATERIAL_CONFLICT', () => {
    const r = two(action('a1', 'd1', { effect: { setState: 'x' } }), action('a2', 'd2', { effect: { holder: 'd2' } }));
    expect(r.blockers.map((b) => b.code)).toEqual(['SHARED_MATERIAL_CONFLICT']);
    expect(r.usesMaterial).toBe(true);
    expect(r.blockers[0].objectId).toBe('parallel');
  });

  it('One material lane only', () => {
    const r = two(action('a1', 'd1', { effect: { setState: 'x' } }), action('a2', 'd2'));
    expect(r.blockers).toEqual([]);
    expect(r.usesMaterial).toBe(true);
  });

  it('Other ways a lane touches material', () => {
    const r1 = two(action('a1', 'd1', { kind: 'read' }), action('a2', 'd2'));
    expect(r1.usesMaterial).toBe(true);
    expect(r1.blockers).toEqual([]);

    const r2 = two(action('a1', 'd1', { pre: [{ kind: 'materialState', state: 'x' }] }), action('a2', 'd2'));
    expect(r2.usesMaterial).toBe(true);
    expect(r2.blockers).toEqual([]);

    const r3 = two(action('a1', 'd1', { effect: { holder: null } }), action('a2', 'd2'));
    expect(r3.usesMaterial).toBe(true);
    expect(r3.blockers).toEqual([]);
  });

  it('unitId rule', () => {
    const p = project([action('a1', 'd3')]);
    const lanes = [lane('L1', [step('s1', 'a1')])];
    expect(codes(p, lanes, 'u1')).toEqual(['DEVICE_OUTSIDE_SUBSTATION']);
    expect(codes(p, lanes)).toEqual([]);
    expect(codes(p, lanes, 'u2')).toEqual([]);
  });

  it('With a unitId the shared-material blocker is attached to that unit', () => {
    const r = checkLanes(project([action('a1', 'd1', { effect: { setState: 'x' } }), action('a2', 'd2', { effect: { setState: 'y' } })]), [lane('L1', [step('s1', 'a1')]), lane('L2', [step('s2', 'a2')])], 'u1');
    expect(r.blockers[0].objectId).toBe('u1');
  });

  it('Skipped steps', () => {
    expect(codes(project([]), [lane('L1', [step('s1', 'ghost')])])).toEqual([]);
    expect(codes(project([action('a1', 'ghostDevice')]), [lane('L1', [step('s1', 'a1')])])).toEqual([]);
  });
});
