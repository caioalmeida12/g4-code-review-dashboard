import { describe, it, expect } from 'vitest';
import { detectCrModel, resolveEffectiveCrModel } from '../crModel';

describe('detectCrModel', () => {
  it('trata como antigo quando há tag cr-front-end-*', () => {
    expect(detectCrModel(['cr-front-end-ok'])).toBe('old');
    expect(detectCrModel(['cr-front-end-corrigir'])).toBe('old');
    expect(detectCrModel(['cr-front-ok'])).toBe('old');
  });

  it('trata como antigo quando há tag cr-back-end-*', () => {
    expect(detectCrModel(['cr-back-end-ok'])).toBe('old');
    expect(detectCrModel(['cr-backend-ok'])).toBe('old');
  });

  it('trata como antigo quando há mistura FE/BE com tags neutras', () => {
    expect(detectCrModel(['cr-ok', 'cr-front-end-ok'])).toBe('old');
    expect(detectCrModel(['cr-corrigir', 'cr-back-end-ok'])).toBe('old');
  });

  it('trata como novo quando não há tags FE/BE', () => {
    expect(detectCrModel([])).toBe('new');
    expect(detectCrModel(['homologação em massa'])).toBe('new');
  });

  it('trata como novo quando só há cr-ok ou cr-corrigir', () => {
    expect(detectCrModel(['cr-ok'])).toBe('new');
    expect(detectCrModel(['cr-corrigir'])).toBe('new');
    expect(detectCrModel(['cr-ok', 'cr-corrigir'])).toBe('new');
  });

  it('aceita tags como objetos com name', () => {
    expect(detectCrModel([{ name: 'cr-front-end-ok' }])).toBe('old');
    expect(detectCrModel([{ name: 'cr-ok' }])).toBe('new');
  });
});

describe('resolveEffectiveCrModel', () => {
  it('força modelo novo quando há MR do flex-platform', () => {
    expect(
      resolveEffectiveCrModel(['cr-front-end-ok'], [
        { project_path: 'desenvolvimento/flex-platform' },
      ]),
    ).toBe('new');
  });

  it('mantém detectCrModel quando não há flex-platform', () => {
    expect(
      resolveEffectiveCrModel(['cr-front-end-ok'], [
        { project_path: 'desenvolvimento/flex-case-front-end' },
      ]),
    ).toBe('old');
    expect(resolveEffectiveCrModel([], [])).toBe('new');
  });
});
