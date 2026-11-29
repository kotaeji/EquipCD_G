import { describe, expect, it } from 'vitest';
import { normalizeSpeed, isRunScenario, scenarioTimeText, RUN_SPEEDS } from '../src/model/scenarios';

describe('normalizeSpeed', () => {
  it('returns input for all RUN_SPEEDS values', () => {
    for (const speed of RUN_SPEEDS) {
      expect(normalizeSpeed(speed)).toBe(speed);
    }
  });

  it('returns 1 for invalid speeds', () => {
    expect(normalizeSpeed(3)).toBe(1);
    expect(normalizeSpeed(0)).toBe(1);
    expect(normalizeSpeed(-1)).toBe(1);
    expect(normalizeSpeed(Number.NaN)).toBe(1);
  });
});

describe('isRunScenario', () => {
  const valid = { id: 'scn-1', name: 'Read fail', feedCount: 3, feedInterval: 2, speed: 1, injections: [{ actionId: 'a1', readFail: true, readFailFirstN: 2 }, { stepId: 's1', neverTrueSignalId: 'sig1' }] };

  it('returns true for valid scenarios', () => {
    expect(isRunScenario(valid)).toBe(true);
    expect(isRunScenario({ ...valid, feedInterval: null })).toBe(true);
    expect(isRunScenario({ ...valid, injections: [] })).toBe(true);
  });

  it('returns false for invalid scenarios', () => {
    expect(isRunScenario({ ...valid, id: '' })).toBe(false);
    expect(isRunScenario({ ...valid, name: '   ' })).toBe(false);
    expect(isRunScenario({ ...valid, feedCount: 0 })).toBe(false);
    expect(isRunScenario({ ...valid, feedCount: 1.5 })).toBe(false);
    expect(isRunScenario({ ...valid, feedInterval: -1 })).toBe(false);
    expect(isRunScenario({ ...valid, feedInterval: Number.NaN })).toBe(false);
    expect(isRunScenario({ ...valid, speed: Number.NaN })).toBe(false);
    expect(isRunScenario({ ...valid, speed: '1' })).toBe(false);
    expect(isRunScenario({ ...valid, injections: 'x' })).toBe(false);
    expect(isRunScenario({ ...valid, injections: [{ readFail: true }] })).toBe(false);
    expect(isRunScenario({ ...valid, injections: [{ actionId: 'a1', readFail: false }] })).toBe(false);
    expect(isRunScenario({ ...valid, injections: [{ actionId: 'a1', readFailFirstN: Number.NaN }] })).toBe(false);
    expect(isRunScenario(null)).toBe(false);
    expect(isRunScenario('scn-1')).toBe(false);
  });
});

describe('scenarioTimeText', () => {
  it('formats milliseconds correctly', () => {
    expect(scenarioTimeText(null)).toBe('—');
    expect(scenarioTimeText(0)).toBe('00:00.000');
    expect(scenarioTimeText(11100)).toBe('00:11.100');
    expect(scenarioTimeText(61500)).toBe('01:01.500');
  });
});
