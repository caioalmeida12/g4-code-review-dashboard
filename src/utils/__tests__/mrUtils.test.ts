import { describe, it, expect } from 'vitest';
import {
  getMRProjectName,
  isFrontendMR,
  getNextMrIid,
  areAllDiffFilesViewed,
  isFlexPlatformMr,
  isFlexUcMr,
  isMonorepoMr,
  shouldAdvanceToQaAfterMerge,
  isTestDiffPath,
  getReviewableDiffPaths,
  getNextDiffFileToSelect,
} from '../mrUtils';

describe('mrUtils', () => {
  describe('getMRProjectName', () => {
    it('deve extrair o nome do projeto a partir de project_path', () => {
      expect(getMRProjectName({ project_path: 'desenvolvimento/crm-service' })).toBe('crm-service');
      expect(getMRProjectName({ project_path: 'desenvolvimento/flex-case-front-end' })).toBe('flex-case-front-end');
      expect(getMRProjectName({ project_path: 'grupo/subgrupo/meu-servico' })).toBe('meu-servico');
    });

    it('deve extrair o nome do projeto a partir de web_url quando project_path não for informado', () => {
      expect(
        getMRProjectName({ web_url: 'https://gitlab.g4.com/front/flex-case/-/merge_requests/101' })
      ).toBe('flex-case');
      expect(
        getMRProjectName({ web_url: 'https://git.g4flex.com.br/desenvolvimento/crm-service/-/merge_requests/42' })
      ).toBe('crm-service');
    });

    it('deve retornar fallback "Projeto" se nenhuma informação estiver presente', () => {
      expect(getMRProjectName({})).toBe('Projeto');
    });
  });

  describe('isFrontendMR', () => {
    it('deve identificar projetos de front-end corretamente', () => {
      expect(isFrontendMR({ project_path: 'desenvolvimento/flex-case-front-end' })).toBe(true);
      expect(isFrontendMR({ project_path: 'desenvolvimento/cr-web' })).toBe(true);
      expect(isFrontendMR({ web_url: 'https://gitlab.g4.com/front/frontend-app/-/merge_requests/1' })).toBe(true);
    });

    it('deve identificar projetos que não são front-end (back-end, microserviços) corretamente', () => {
      expect(isFrontendMR({ project_path: 'desenvolvimento/crm-service' })).toBe(false);
      expect(isFrontendMR({ project_path: 'desenvolvimento/flex-api' })).toBe(false);
      expect(isFrontendMR({ project_path: 'desenvolvimento/mikrotik-service' })).toBe(false);
      expect(isFrontendMR({ web_url: 'https://git.g4flex.com.br/desenvolvimento/ami-service/-/merge_requests/10' })).toBe(false);
    });
  });

  describe('isFlexPlatformMr', () => {
    it('reconhece project_path e web_url do monorepo pai', () => {
      expect(isFlexPlatformMr({ project_path: 'desenvolvimento/flex-platform' })).toBe(true);
      expect(isFlexPlatformMr({ project_path: 'flex-platform' })).toBe(true);
      expect(
        isFlexPlatformMr({
          web_url:
            'https://git.g4flex.com.br:8081/desenvolvimento/flex-platform/-/merge_requests/154',
        }),
      ).toBe(true);
      expect(isFlexPlatformMr({ project_path: 'desenvolvimento/flex-case-front-end' })).toBe(
        false,
      );
    });
  });

  describe('shouldAdvanceToQaAfterMerge', () => {
    it('avança Homolog QA só no flex-platform', () => {
      expect(shouldAdvanceToQaAfterMerge('desenvolvimento/flex-platform')).toBe(true);
      expect(shouldAdvanceToQaAfterMerge('flex-platform')).toBe(true);
      expect(shouldAdvanceToQaAfterMerge('desenvolvimento/flex-case-front-end')).toBe(false);
      expect(shouldAdvanceToQaAfterMerge(undefined)).toBe(false);
    });
  });

  describe('isFlexUcMr / isMonorepoMr', () => {
    it('reconhece flex-uc e monorepos', () => {
      expect(isFlexUcMr({ project_path: 'desenvolvimento/flex-uc' })).toBe(true);
      expect(
        isFlexUcMr({
          web_url: 'https://git.example/desenvolvimento/flex-uc/-/merge_requests/10',
        }),
      ).toBe(true);
      expect(isMonorepoMr({ project_path: 'desenvolvimento/flex-platform' })).toBe(true);
      expect(isMonorepoMr({ project_path: 'desenvolvimento/flex-uc' })).toBe(true);
      expect(isMonorepoMr({ project_path: 'desenvolvimento/crm-service' })).toBe(false);
    });
  });

  describe('getNextMrIid / areAllDiffFilesViewed', () => {
    it('retorna o próximo iid e null no último', () => {
      const mrs = [{ iid: 444 }, { iid: 3884 }, { iid: 93 }];
      expect(getNextMrIid(mrs, 444)).toBe(3884);
      expect(getNextMrIid(mrs, 3884)).toBe(93);
      expect(getNextMrIid(mrs, 93)).toBeNull();
      expect(getNextMrIid(mrs, 999)).toBeNull();
    });

    it('considera todos vistos só quando a lista não está vazia e todos os paths estão no set', () => {
      expect(areAllDiffFilesViewed([], new Set(['a']))).toBe(false);
      expect(areAllDiffFilesViewed(['a.js', 'b.js'], new Set(['a.js']))).toBe(false);
      expect(areAllDiffFilesViewed(['a.js', 'b.js'], new Set(['a.js', 'b.js']))).toBe(true);
    });

    it('ignora arquivos de teste no critério de todos vistos quando há arquivos de produção', () => {
      const paths = [
        'src/hooks/useX.ts',
        'src/hooks/__tests__/useX.test.ts',
        'apps/flex-case-front-end/src/components/ImportData/utils/validateImportSpreadsheetRows.test.ts',
        'src/hooks/useX.spec.tsx',
      ];
      expect(areAllDiffFilesViewed(paths, new Set(['src/hooks/useX.ts']))).toBe(true);
      expect(areAllDiffFilesViewed(paths, new Set())).toBe(false);
    });

    it('exige ver testes quando o MR só tem arquivos de teste', () => {
      const paths = ['src/hooks/__tests__/useX.test.ts', 'foo.spec.js'];
      expect(areAllDiffFilesViewed(paths, new Set(['src/hooks/__tests__/useX.test.ts']))).toBe(
        false,
      );
      expect(
        areAllDiffFilesViewed(
          paths,
          new Set(['src/hooks/__tests__/useX.test.ts', 'foo.spec.js']),
        ),
      ).toBe(true);
    });
  });

  describe('isTestDiffPath / getReviewableDiffPaths / getNextDiffFileToSelect', () => {
    it('reconhece .test/.spec e pastas __tests__', () => {
      expect(isTestDiffPath('src/a.test.ts')).toBe(true);
      expect(isTestDiffPath('src/a.spec.jsx')).toBe(true);
      expect(isTestDiffPath('src/__tests__/a.ts')).toBe(true);
      expect(
        isTestDiffPath(
          'apps/flex-case-front-end/src/components/ImportData/utils/validateImportSpreadsheetRows.test.ts',
        ),
      ).toBe(true);
      expect(isTestDiffPath('src/hooks/useX.ts')).toBe(false);
      expect(isTestDiffPath('src/testing/helpers.ts')).toBe(false);
    });

    it('remove testes da lista revisável, com fallback se só houver testes', () => {
      expect(
        getReviewableDiffPaths([
          'src/a.ts',
          'src/a.test.ts',
          'src/__tests__/b.ts',
        ]),
      ).toEqual(['src/a.ts']);
      expect(getReviewableDiffPaths(['src/a.test.ts', 'b.spec.js'])).toEqual([
        'src/a.test.ts',
        'b.spec.js',
      ]);
    });

    it('na sequência de marcar como visto, pula arquivos de teste', () => {
      const paths = [
        'src/a.ts',
        'src/a.test.ts',
        'src/b.ts',
        'src/__tests__/b.test.ts',
        'src/c.ts',
      ];
      expect(getNextDiffFileToSelect(paths, 'src/a.ts', new Set(['src/a.ts']))).toBe(
        'src/b.ts',
      );
      expect(
        getNextDiffFileToSelect(paths, 'src/b.ts', new Set(['src/a.ts', 'src/b.ts'])),
      ).toBe('src/c.ts');
      expect(
        getNextDiffFileToSelect(
          paths,
          'src/c.ts',
          new Set(['src/a.ts', 'src/b.ts', 'src/c.ts']),
        ),
      ).toBeNull();
    });

    it('se o arquivo atual for teste, segue para o próximo revisável não visto', () => {
      const paths = ['src/a.ts', 'src/a.test.ts', 'src/b.ts'];
      expect(getNextDiffFileToSelect(paths, 'src/a.test.ts', new Set(['src/a.ts']))).toBe(
        'src/b.ts',
      );
    });
  });
});
