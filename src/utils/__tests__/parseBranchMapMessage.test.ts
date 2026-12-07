import { describe, expect, it } from 'vitest';
import { parseBranchMapMessage } from '../parseBranchMapMessage';

const MESSAGE_02_12 = `
[Antecipar 26.6] - junho-26,julho-26 e release. Essa não é pra ter mais nada.
[Antecipar 26.7] - julho-26 e release
[Antecipar 26.9] - release
[Homologação em massa] - pre-release
[Homologação produção] - pre-release
[Develop] - develop - "Bugs encontrados na develop"
[Pre-release] - pre-release - "Bugs encontrados na pre-release"
Sprint normal, sem esses prefixos acima - develop
`;

const MESSAGE_05_11 = `
Homologação em massa: pré-release/flex-platform.
Antecipar 26.6: junho-26, julho-26 e pré-release/flex-platform.
Antecipar 26.7: julho-26 e pré-release/flex-platform.
Outros: O que não tiver Antecipar, ou Homologação em Massa, ou Homologação Produção no título, é porque é tarefa da Sprint, e essa deve ser feita na develop/flex-platform.
`;

describe('parseBranchMapMessage', () => {
  it('interpreta o aviso de 02/12/2026', () => {
    const rules = parseBranchMapMessage(MESSAGE_02_12);
    expect(rules.map((rule) => rule.label)).toEqual([
      '[Antecipar 26.6]',
      '[Antecipar 26.7]',
      '[Antecipar 26.9]',
      '[Homologação em massa]',
      '[Homologação produção]',
      '[Develop]',
      '[Pre-release]',
      'Sprint normal (sem prefixos)',
    ]);
    expect(rules[0]).toMatchObject({
      matchType: 'prefix',
      pattern: '[Antecipar 26.6]',
      branches: ['junho-26', 'julho-26', 'release'],
      mismatchKind: 'antecipar_wrong_base',
      frozen: true,
    });
    expect(rules[0]?.note).toMatch(/não é pra ter mais nada/i);
    expect(rules[1]?.branches).toEqual(['julho-26', 'release']);
    expect(rules[2]?.branches).toEqual(['release']);
    expect(rules[3]).toMatchObject({
      matchType: 'regex',
      branches: ['pre-release'],
      mismatchKind: 'homolog_wrong_base',
    });
    expect(rules[4]?.branches).toEqual(['pre-release']);
    expect(rules[5]).toMatchObject({
      matchType: 'prefix',
      pattern: '[Develop]',
      branches: ['develop'],
      note: 'Bugs encontrados na develop',
      mismatchKind: 'feature_wrong_base',
    });
    expect(rules[6]).toMatchObject({
      matchType: 'regex',
      branches: ['pre-release'],
      note: 'Bugs encontrados na pre-release',
      mismatchKind: 'homolog_wrong_base',
    });
    expect(rules[7]).toMatchObject({
      matchType: 'fallback',
      pattern: '',
      branches: ['develop'],
      mismatchKind: 'feature_wrong_base',
    });
  });

  it('interpreta o aviso de 05/11/2026', () => {
    const rules = parseBranchMapMessage(MESSAGE_05_11);
    expect(rules).toHaveLength(4);
    expect(rules[0]).toMatchObject({
      label: '[Homologação em massa]',
      branches: ['pre-release'],
      mismatchKind: 'homolog_wrong_base',
    });
    expect(rules[1]).toMatchObject({
      label: '[Antecipar 26.6]',
      matchType: 'prefix',
      branches: ['junho-26', 'julho-26', 'pre-release'],
      mismatchKind: 'antecipar_wrong_base',
    });
    expect(rules[2]).toMatchObject({
      label: '[Antecipar 26.7]',
      branches: ['julho-26', 'pre-release'],
    });
    expect(rules[3]).toMatchObject({
      label: 'Outros',
      matchType: 'fallback',
      branches: ['develop'],
      mismatchKind: 'feature_wrong_base',
    });
    expect(rules.some((rule) => rule.frozen)).toBe(false);
  });
});
