import { describe, it, expect } from 'vitest';
import {
  parseHomologVersion,
  classifyExpectedTarget,
  classifyBaseMismatch,
  describeBaseMismatch,
  type BaseMismatchReason,
} from '../baseClassification';

describe('parseHomologVersion', () => {
  it('extrai VER do título Homologação em Massa', () => {
    expect(parseHomologVersion('[Homologação em Massa 26.9] fix algo')).toEqual({
      major: 26,
      minor: 9,
    });
    expect(parseHomologVersion('[Homologacao em massa 26.7.1] bug')).toEqual({
      major: 26,
      minor: 7,
      patch: 1,
    });
  });

  it('retorna null sem prefixo Homologação', () => {
    expect(parseHomologVersion('feat: filtro de equipe')).toBeNull();
    expect(parseHomologVersion('[Antecipar 26.9] algo')).toBeNull();
  });
});

describe('classifyExpectedTarget', () => {
  it('Homolog ≥26.9 → pre-release', () => {
    expect(classifyExpectedTarget('[Homologação em Massa 26.9] x')).toBe('pre-release');
    expect(classifyExpectedTarget('[Homologação em Massa 27.0] x')).toBe('pre-release');
  });

  it('Homolog <26.9 → frozen', () => {
    expect(classifyExpectedTarget('[Homologação em Massa 26.7] x')).toBe('frozen');
    expect(classifyExpectedTarget('[Homologação em Massa 26.8] x')).toBe('frozen');
  });

  it('sem Homologação → develop', () => {
    expect(classifyExpectedTarget('feat: algo')).toBe('develop');
  });
});

describe('classifyBaseMismatch', () => {
  it('Homolog≥26.9 com target develop → mismatch homolog_wrong_base', () => {
    expect(classifyBaseMismatch('[Homologação em Massa 26.9] x', 'develop')).toBe(
      'homolog_wrong_base',
    );
  });

  it('Homolog≥26.9 com target pre-release → ok', () => {
    expect(classifyBaseMismatch('[Homologação em Massa 26.9] x', 'pre-release')).toBeNull();
  });

  it('feature com target pre-release → feature_on_pre_release', () => {
    expect(classifyBaseMismatch('feat: filtro', 'pre-release')).toBe('feature_on_pre_release');
  });

  it('feature com target develop → ok', () => {
    expect(classifyBaseMismatch('feat: filtro', 'develop')).toBeNull();
  });

  it('feature com target main/master/mensal → feature_wrong_base', () => {
    expect(classifyBaseMismatch('feat: filtro', 'main')).toBe('feature_wrong_base');
    expect(classifyBaseMismatch('feat: filtro', 'master')).toBe('feature_wrong_base');
    expect(classifyBaseMismatch('feat: filtro', 'junho-26')).toBe('feature_wrong_base');
  });

  it('Homolog<26.9 em pre-release → frozen_on_pre_release', () => {
    expect(classifyBaseMismatch('[Homologação em Massa 26.7] x', 'pre-release')).toBe(
      'frozen_on_pre_release',
    );
  });

  it('Homolog frozen fora de pre-release também é mismatch (congelado)', () => {
    const reason: BaseMismatchReason | null = classifyBaseMismatch(
      '[Homologação em Massa 26.7] x',
      'develop',
    );
    expect(reason).toBe('frozen_invalid');
  });
});

describe('describeBaseMismatch', () => {
  it('inclui esperado e atual', () => {
    const text = describeBaseMismatch('feature_wrong_base', 'feat: x', 'master');
    expect(text).toMatch(/develop/i);
    expect(text).toMatch(/master/i);
  });
});
