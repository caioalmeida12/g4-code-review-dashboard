import { describe, it, expect } from 'vitest';
import { getMRProjectName, isFrontendMR } from '../mrUtils';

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

    it('deve retornar fallback "Projeto G4" se nenhuma informação estiver presente', () => {
      expect(getMRProjectName({})).toBe('Projeto G4');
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
});
