import { describe, it, expect } from 'vitest';
import {
  getMRProjectName,
  isFrontendMR,
  getNextMrIid,
  areAllDiffFilesViewed,
  isFlexPlatformMr,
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
  });
});
