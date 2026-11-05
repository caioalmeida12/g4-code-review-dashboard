import { describe, it, expect } from 'vitest';
import {
  parseHomologVersion,
  classifyExpectedTarget,
  classifyBaseMismatch,
  classifyTaskLane,
  allowedTargets,
  describeBaseMismatch,
  listWrongBaseBranches,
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

  it('retorna null sem prefixo Homologação em Massa', () => {
    expect(parseHomologVersion('feat: filtro de equipe')).toBeNull();
    expect(parseHomologVersion('[Antecipar 26.9] algo')).toBeNull();
  });
});

describe('classifyTaskLane', () => {
  it('Homologação em Massa', () => {
    expect(classifyTaskLane('[Homologação em Massa 26.9] x')).toBe('homolog_massa');
    expect(classifyTaskLane('[Homologação em Massa 26.7] x')).toBe('homolog_massa');
  });

  it('Antecipar 26.6 / 26.7 / other', () => {
    expect(classifyTaskLane('[Antecipar 26.6] x')).toBe('antecipar_26_6');
    expect(classifyTaskLane('[Antecipar 26.7] x')).toBe('antecipar_26_7');
    expect(classifyTaskLane('[Antecipar 26.5] x')).toBe('antecipar_other');
  });

  it('Homologação Produção e Sprint', () => {
    expect(classifyTaskLane('[Homologação em Produção 26.9] x')).toBe('homolog_producao');
    expect(classifyTaskLane('feat: algo')).toBe('sprint');
  });
});

describe('classifyExpectedTarget / allowedTargets', () => {
  it('Homologação em Massa → pre-release (qualquer VER)', () => {
    expect(classifyExpectedTarget('[Homologação em Massa 26.9] x')).toBe('pre-release');
    expect(classifyExpectedTarget('[Homologação em Massa 26.7] x')).toBe('pre-release');
    expect(allowedTargets('[Homologação em Massa 26.7] x')).toEqual(['pre-release']);
  });

  it('Antecipar 26.6 / 26.7 → multi-base', () => {
    expect(allowedTargets('[Antecipar 26.6] x')).toEqual([
      'junho-26',
      'julho-26',
      'pre-release',
    ]);
    expect(allowedTargets('[Antecipar 26.7] x')).toEqual(['julho-26', 'pre-release']);
    expect(classifyExpectedTarget('[Antecipar 26.6] x')).toBe(
      'junho-26 | julho-26 | pre-release',
    );
  });

  it('Sprint → develop; ask lanes → ask', () => {
    expect(classifyExpectedTarget('feat: algo')).toBe('develop');
    expect(classifyExpectedTarget('[Homologação em Produção 26.9] x')).toBe('ask');
    expect(classifyExpectedTarget('[Antecipar 26.5] x')).toBe('ask');
  });
});

describe('classifyBaseMismatch', () => {
  it('Homologação em Massa com target develop → homolog_wrong_base', () => {
    expect(classifyBaseMismatch('[Homologação em Massa 26.9] x', 'develop')).toBe(
      'homolog_wrong_base',
    );
    expect(classifyBaseMismatch('[Homologação em Massa 26.7] x', 'develop')).toBe(
      'homolog_wrong_base',
    );
  });

  it('Homologação em Massa com target pre-release → ok', () => {
    expect(classifyBaseMismatch('[Homologação em Massa 26.9] x', 'pre-release')).toBeNull();
    expect(classifyBaseMismatch('[Homologação em Massa 26.7] x', 'pre-release')).toBeNull();
  });

  it('Sprint com target pre-release → feature_on_pre_release', () => {
    expect(classifyBaseMismatch('feat: filtro', 'pre-release')).toBe('feature_on_pre_release');
  });

  it('Sprint com target develop → ok', () => {
    expect(classifyBaseMismatch('feat: filtro', 'develop')).toBeNull();
  });

  it('Sprint com target main/master/mensal → feature_wrong_base', () => {
    expect(classifyBaseMismatch('feat: filtro', 'main')).toBe('feature_wrong_base');
    expect(classifyBaseMismatch('feat: filtro', 'master')).toBe('feature_wrong_base');
    expect(classifyBaseMismatch('feat: filtro', 'junho-26')).toBe('feature_wrong_base');
  });

  it('Antecipar 26.6 aceita junho-26 / julho-26 / pre-release', () => {
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'junho-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'julho-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'pre-release')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'develop')).toBe('antecipar_wrong_base');
  });

  it('Antecipar 26.7 aceita julho-26 / pre-release', () => {
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'julho-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'pre-release')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'junho-26')).toBe('antecipar_wrong_base');
  });

  it('Homologação Produção / Antecipar other → sem mismatch automático', () => {
    expect(classifyBaseMismatch('[Homologação em Produção 26.9] x', 'develop')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.5] x', 'master')).toBeNull();
  });
});

describe('describeBaseMismatch', () => {
  it('inclui esperado e atual', () => {
    const text = describeBaseMismatch('feature_wrong_base', 'feat: x', 'master');
    expect(text).toMatch(/develop/i);
    expect(text).toMatch(/master/i);
  });
});

describe('listWrongBaseBranches', () => {
  it('retorna só MRs com target fora da política', () => {
    const title = '[Homologação em Massa 26.9] checkbox callcenter';
    const listed = listWrongBaseBranches(title, [
      {
        iid: 10,
        source_branch: 'fix/a-develop',
        target_branch: 'develop',
        project_path: 'g4/flex-platform',
      },
      {
        iid: 11,
        source_branch: 'fix/b-pre-release',
        target_branch: 'pre-release',
      },
      {
        iid: 12,
        source_branch: 'fix/c-main',
        target_branch: 'main',
      },
    ]);
    expect(listed).toHaveLength(2);
    expect(listed.map((w) => w.mrIid)).toEqual([10, 12]);
    expect(listed[0]).toMatchObject({
      targetBranch: 'develop',
      expectedTarget: 'pre-release',
      projectPath: 'g4/flex-platform',
    });
  });
});
