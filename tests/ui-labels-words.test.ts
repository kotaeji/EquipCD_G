import { describe, expect, it } from 'vitest';
import type { Project } from '../src/model/types';
import { devName, effectLabel, flowBlockWord, flowBlockTitle, runStatusLabel, runStatusBar } from '../src/ui/labels';
import type { FlowBlockKind } from '../src/ui/labels';

const p = { units: [{ id: 'u1', name: 'Loader' }], devices: [{ id: 'd1', name: 'Picker A' }] } as unknown as Project;

describe('flowBlockWord', () => {
  it('returns non-empty unique words matching flowBlockTitle for each kind', () => {
    const kinds: FlowBlockKind[] = ['branch', 'parallel', 'loop', 'retry', 'wait'];
    const words = kinds.map(flowBlockWord);
    expect(words.every(w => w.length > 0)).toBe(true);
    expect(new Set(words).size).toBe(5);
    for (const kind of kinds) {
      expect(flowBlockWord(kind)).toBe(flowBlockTitle(kind, ''));
    }
  });
});

describe('runStatusLabel', () => {
  it('treats null, undefined, and empty string as idle', () => {
    const idleLabel = runStatusLabel('idle');
    expect(runStatusLabel(null)).toBe(idleLabel);
    expect(runStatusLabel(undefined)).toBe(idleLabel);
    expect(runStatusLabel('')).toBe(idleLabel);
  });

  it('returns distinct labels that do not match their keys', () => {
    const statuses = ['idle', 'running', 'paused', 'completed', 'error'];
    const labels = statuses.map(runStatusLabel);
    expect(new Set(labels).size).toBe(5);
    for (let i = 0; i < statuses.length; i++) {
      expect(labels[i]).not.toBe(statuses[i]);
    }
  });

  it('returns the input string itself for unknown status', () => {
    expect(runStatusLabel('weird')).toBe('weird');
  });
});

describe('runStatusBar', () => {
  it('running status matches its label without prefix', () => {
    expect(runStatusBar('running')).toBe(runStatusLabel('running'));
  });

  it('prefixes other statuses with 실행', () => {
    const statuses = ['idle', 'paused', 'completed', 'error', null];
    for (const s of statuses) {
      expect(runStatusBar(s)).toBe(`실행 ${runStatusLabel(s)}`);
    }
  });

  it('prefixes unknown status with 실행', () => {
    expect(runStatusBar('weird')).toBe('실행 weird');
  });
});

describe('devName', () => {
  it('returns (없음) for null, undefined, and empty string', () => {
    expect(devName(p, null)).toBe('(없음)');
    expect(devName(p, undefined)).toBe('(없음)');
    expect(devName(p, '')).toBe('(없음)');
  });

  it('returns device name for valid id and fallback for ghost', () => {
    expect(devName(p, 'd1')).toBe('Picker A');
    const ghost = devName(p, 'ghost');
    expect(ghost).toContain('없음');
    expect(ghost).toContain('ghost');
  });
});

describe('effectLabel', () => {
  it('handles empty effect and moveTo cases', () => {
    expect(effectLabel(p, {})).toBe('(자재 변화 없음)');
    expect(effectLabel(p, { moveTo: 'u1' })).toContain('Loader');
    expect(effectLabel(p, { moveTo: 'EXIT' })).toContain('배출');
  });

  it('handles setState and holder cases', () => {
    expect(effectLabel(p, { setState: 'done' })).toContain('done');
    expect(effectLabel(p, { setState: 'done' })).not.toContain('Loader');
    expect(effectLabel(p, { holder: 'd1' })).toContain('Picker A');
    expect(effectLabel(p, { holder: null })).toBe('놓음');
  });

  it('handles all three properties together', () => {
    const all = effectLabel(p, { moveTo: 'u1', setState: 'done', holder: 'd1' });
    expect(all.split(', ')).toHaveLength(3);
    expect(all.indexOf('Loader')).toBeLessThan(all.indexOf('done'));
    expect(all.indexOf('done')).toBeLessThan(all.indexOf('Picker A'));
  });
});
