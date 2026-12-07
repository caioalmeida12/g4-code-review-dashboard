import { describe, it, expect, afterEach } from 'vitest';
import {
  parseHomologVersion,
  classifyExpectedTarget,
  classifyBaseMismatch,
  classifyTaskLane,
  allowedTargets,
  isRevertMr,
  describeBaseMismatch,
  listWrongBaseBranches,
  setActiveBranchMapRules,
  resetActiveBranchMapRules,
} from '../baseClassification';
import type { BranchMapRule } from '../../types/branchMap';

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

  it('Antecipar 26.6 / 26.7 / 26.9 / other', () => {
    expect(classifyTaskLane('[Antecipar 26.6] x')).toBe('antecipar_26_6');
    expect(classifyTaskLane('[Antecipar 26.7] x')).toBe('antecipar_26_7');
    expect(classifyTaskLane('[Antecipar 26.9] x')).toBe('antecipar_26_9');
    expect(classifyTaskLane('[Antecipar 26.5] x')).toBe('antecipar_other');
  });

  it('Homologação Produção, [Pre-release], [Develop] e Sprint', () => {
    expect(classifyTaskLane('[Homologação em Produção 26.9] x')).toBe('homolog_producao');
    expect(classifyTaskLane('[Homologação produção] x')).toBe('homolog_producao');
    expect(classifyTaskLane('[Pre-release] bug na pre-release')).toBe('pre_release_bug');
    expect(classifyTaskLane('[Develop] bug na develop')).toBe('develop_bug');
    expect(classifyTaskLane('feat: algo')).toBe('sprint');
  });
});

describe('classifyExpectedTarget / allowedTargets', () => {
  it('Homologação em Massa → pre-release (qualquer VER)', () => {
    expect(classifyExpectedTarget('[Homologação em Massa 26.9] x')).toBe('pre-release');
    expect(classifyExpectedTarget('[Homologação em Massa 26.7] x')).toBe('pre-release');
    expect(allowedTargets('[Homologação em Massa 26.7] x')).toEqual(['pre-release']);
  });

  it('Antecipar 26.6 / 26.7 / 26.9 → release (+ mensais em 26.6/26.7)', () => {
    expect(allowedTargets('[Antecipar 26.6] x')).toEqual([
      'junho-26',
      'julho-26',
      'release',
    ]);
    expect(allowedTargets('[Antecipar 26.7] x')).toEqual(['julho-26', 'release']);
    expect(allowedTargets('[Antecipar 26.9] x')).toEqual(['release']);
    expect(classifyExpectedTarget('[Antecipar 26.6] x')).toBe(
      'junho-26 | julho-26 | release',
    );
    expect(classifyExpectedTarget('[Antecipar 26.9] x')).toBe('release');
  });

  it('Homologação Produção / [Pre-release] → pre-release; [Develop] / Sprint → develop; Antecipar desconhecido → ask', () => {
    expect(classifyExpectedTarget('[Homologação produção] x')).toBe('pre-release');
    expect(classifyExpectedTarget('[Homologação em Produção 26.9] x')).toBe('pre-release');
    expect(classifyExpectedTarget('[Pre-release] bug')).toBe('pre-release');
    expect(classifyExpectedTarget('[Develop] bug')).toBe('develop');
    expect(classifyExpectedTarget('feat: algo')).toBe('develop');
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

  it('Sprint em repo separado (main/master) não é mismatch — mapa só no flex-platform', () => {
    expect(
      classifyBaseMismatch('OUT006-[ATIVAÇÃO] SLA', 'main', {
        project_path: 'desenvolvimento/crm-service',
      }),
    ).toBeNull();
    expect(
      classifyBaseMismatch('feat: filtro', 'master', {
        project_path: 'desenvolvimento/flex-case-front-end',
      }),
    ).toBeNull();
    // Sem project_path → mapa antigo (conservador)
    expect(classifyBaseMismatch('feat: filtro', 'master')).toBe('feature_wrong_base');
  });

  it('Sprint no flex-platform mirando main continua feature_wrong_base', () => {
    expect(
      classifyBaseMismatch('feat: filtro', 'main', {
        project_path: 'desenvolvimento/flex-platform',
      }),
    ).toBe('feature_wrong_base');
  });

  it('Antecipar 26.6 aceita junho-26 / julho-26 / release', () => {
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'junho-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'julho-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'release')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'pre-release')).toBe('antecipar_wrong_base');
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'develop')).toBe('antecipar_wrong_base');
  });

  it('Antecipar 26.7 aceita julho-26 / release', () => {
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'julho-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'release')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'pre-release')).toBe('antecipar_wrong_base');
    expect(classifyBaseMismatch('[Antecipar 26.7] x', 'junho-26')).toBe('antecipar_wrong_base');
  });

  it('Antecipar 26.9 aceita somente release', () => {
    expect(classifyBaseMismatch('[Antecipar 26.9] x', 'release')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.9] x', 'pre-release')).toBe('antecipar_wrong_base');
    expect(classifyBaseMismatch('[Antecipar 26.9] x', 'develop')).toBe('antecipar_wrong_base');
  });

  it('Homologação Produção e [Pre-release] exigem pre-release', () => {
    expect(classifyBaseMismatch('[Homologação produção] x', 'pre-release')).toBeNull();
    expect(classifyBaseMismatch('[Homologação em Produção 26.9] x', 'develop')).toBe(
      'homolog_wrong_base',
    );
    expect(classifyBaseMismatch('[Pre-release] bug', 'pre-release')).toBeNull();
    expect(classifyBaseMismatch('[Pre-release] bug', 'develop')).toBe('homolog_wrong_base');
  });

  it('[Develop] exige develop', () => {
    expect(classifyBaseMismatch('[Develop] bug', 'develop')).toBeNull();
    expect(classifyBaseMismatch('[Develop] bug', 'pre-release')).toBe('feature_on_pre_release');
    expect(classifyBaseMismatch('[Develop] bug', 'release')).toBe('feature_wrong_base');
  });

  it('Antecipar other → sem mismatch automático', () => {
    expect(classifyBaseMismatch('[Antecipar 26.5] x', 'master')).toBeNull();
  });

  it('revert para develop não é base errada', () => {
    const title = '[Homologação em Massa 26.9] contador Kanban';
    const byTitle = {
      title: 'revert: remove contador Kanban indevido do develop (Homologação em Massa)',
      source_branch: 'fix/17tmpu8jguu-outro',
    };
    const bySource = {
      title: 'fix: contador',
      source_branch: 'fix/17tmpu8jguu-revert-contador-kanban-develop',
    };
    expect(isRevertMr(byTitle)).toBe(true);
    expect(isRevertMr(bySource)).toBe(true);
    expect(classifyBaseMismatch(title, 'develop', byTitle)).toBeNull();
    expect(classifyBaseMismatch(title, 'develop', bySource)).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.6] x', 'develop', bySource)).toBeNull();
  });

  it('revert fora de develop continua sujeito ao mapa', () => {
    const mr = {
      title: 'Revert "fix: contador"',
      source_branch: 'revert-abc123',
    };
    expect(
      classifyBaseMismatch('[Homologação em Massa 26.9] x', 'main', mr),
    ).toBe('homolog_wrong_base');
    expect(classifyBaseMismatch('feat: filtro', 'pre-release', mr)).toBe(
      'feature_on_pre_release',
    );
  });

  it('fix comum para develop em Homologação em Massa continua errado', () => {
    expect(
      classifyBaseMismatch('[Homologação em Massa 26.9] x', 'develop', {
        title: 'fix: contador',
        source_branch: 'fix/17tmpu8jguu-contador-kanban-develop',
      }),
    ).toBe('homolog_wrong_base');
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
  it('retorna só MRs flex-platform com target fora da política', () => {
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
        project_path: 'g4/flex-platform',
      },
      {
        iid: 12,
        source_branch: 'fix/c-main',
        target_branch: 'main',
        project_path: 'desenvolvimento/crm-service',
      },
    ]);
    expect(listed).toHaveLength(1);
    expect(listed.map((w) => w.mrIid)).toEqual([10]);
    expect(listed[0]).toMatchObject({
      targetBranch: 'develop',
      expectedTarget: 'pre-release',
      projectPath: 'g4/flex-platform',
    });
  });

  it('não lista revert que mira develop', () => {
    const listed = listWrongBaseBranches('[Homologação em Massa 26.9] kanban', [
      {
        iid: 20,
        title: 'revert: remove contador Kanban indevido do develop',
        source_branch: 'fix/17tmpu8jguu-revert-contador-kanban-develop',
        target_branch: 'develop',
      },
      {
        iid: 21,
        title: 'fix: contador',
        source_branch: 'fix/17tmpu8jguu-contador-develop',
        target_branch: 'develop',
      },
    ]);
    expect(listed.map((w) => w.mrIid)).toEqual([21]);
  });
});

describe('mapa de branches ativo', () => {
  afterEach(() => {
    resetActiveBranchMapRules();
  });

  const customRules: BranchMapRule[] = [
    {
      id: 'ant-26-5',
      label: '[Antecipar 26.5]',
      matchType: 'prefix',
      pattern: '[Antecipar 26.5]',
      branches: ['maio-26'],
      mismatchKind: 'antecipar_wrong_base',
    },
    {
      id: 'fallback',
      label: 'Sprint',
      matchType: 'fallback',
      pattern: '',
      branches: ['release'],
      mismatchKind: 'feature_wrong_base',
    },
  ];

  it('setActiveBranchMapRules altera allowedTargets e classifyBaseMismatch', () => {
    setActiveBranchMapRules(customRules);
    expect(allowedTargets('[Antecipar 26.5] x')).toEqual(['maio-26']);
    expect(classifyBaseMismatch('[Antecipar 26.5] x', 'maio-26')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.5] x', 'develop')).toBe('antecipar_wrong_base');
    expect(allowedTargets('feat: livre')).toEqual(['release']);
    expect(classifyBaseMismatch('feat: livre', 'pre-release')).toBe('feature_on_pre_release');
    expect(classifyBaseMismatch('feat: livre', 'develop')).toBe('feature_wrong_base');
  });

  it('regex inválida não quebra a classificação', () => {
    setActiveBranchMapRules([
      {
        id: 'bad',
        label: 'ruim',
        matchType: 'regex',
        pattern: '(',
        branches: ['release'],
        mismatchKind: 'feature_wrong_base',
      },
      customRules[1]!,
    ]);
    expect(() => allowedTargets('feat: livre')).not.toThrow();
    expect(allowedTargets('feat: livre')).toEqual(['release']);
  });

  it('resetActiveBranchMapRules restaura o mapa vigente', () => {
    setActiveBranchMapRules(customRules);
    resetActiveBranchMapRules();
    expect(allowedTargets('[Antecipar 26.7] x')).toEqual(['julho-26', 'release']);
    expect(allowedTargets('[Antecipar 26.5] x')).toBeNull();
    expect(classifyBaseMismatch('[Antecipar 26.5] x', 'master')).toBeNull();
  });
});
