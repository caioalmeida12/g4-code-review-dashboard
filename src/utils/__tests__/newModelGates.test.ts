import { describe, it, expect } from 'vitest';
import { evaluateTaskMergeReadiness } from '../newModelGates';
import type { GitLabMR } from '../../types/mr';

function makeMr(overrides: Partial<GitLabMR> = {}): GitLabMR {
  return {
    id: 1,
    iid: 1,
    title: 'fix',
    description: '',
    state: 'opened',
    web_url: 'https://gitlab/x/-/merge_requests/1',
    source_branch: 'fix/x-pre-release',
    target_branch: 'pre-release',
    has_conflicts: false,
    detailed_merge_status: 'mergeable',
    synced: true,
    discussions_resolved: true,
    unresolved_discussions_count: 0,
    author: { name: 'a', username: 'a' },
    pipeline: { id: 1, status: 'success', web_url: '', jobs: [] },
    ...overrides,
  };
}

describe('evaluateTaskMergeReadiness', () => {
  it('habilita merge no modelo novo com gates ok e prova atestada', () => {
    const result = evaluateTaskMergeReadiness(
      { name: '[Homologação em Massa 26.9] fix', tags: [] },
      [makeMr({ project_path: 'desenvolvimento/flex-platform' })],
      null,
      true,
    );
    expect(result.model).toBe('new');
    expect(result.gate.allowed).toBe(true);
    expect(result.squash).toBe(true);
  });

  it('bloqueia sem atestado de prova mesmo com demais gates ok', () => {
    expect(
      evaluateTaskMergeReadiness(
        { name: '[Homologação em Massa 26.9] fix', tags: [] },
        [makeMr({ project_path: 'desenvolvimento/flex-platform' })],
      ).gate.allowed,
    ).toBe(false);
  });

  it('repo separado no modelo novo: só aprovar (não mergear)', () => {
    const result = evaluateTaskMergeReadiness(
      {
        name: 'NOV000-[Antecipar 26.6] busca lista',
        tags: [{ name: 'cr-ok', tag_fg: '', tag_bg: '' }],
      },
      [
        makeMr({
          project_path: 'desenvolvimento/flex-desk',
          target_branch: 'julho-26',
          source_branch: 'fix/busca-campo-lista-protocolo-julho-26',
        }),
      ],
      null,
      true,
    );
    expect(result.model).toBe('new');
    expect(result.gate.allowed).toBe(false);
    expect(result.gate.approveOnly).toBe(true);
    expect(result.gate.reason).toMatch(/só aprovar/i);
  });

  it('bloqueia legado (repo separado) e base errada no flex-platform', () => {
    expect(
      evaluateTaskMergeReadiness(
        { name: '[Homologação em Massa 26.9] fix', tags: [{ name: 'cr-front-end-ok', tag_fg: '', tag_bg: '' }] },
        [makeMr({ project_path: 'desenvolvimento/flex-case-front-end' })],
        null,
        true,
      ).gate.allowed,
    ).toBe(false);

    expect(
      evaluateTaskMergeReadiness(
        { name: '[Homologação em Massa 26.9] fix', tags: [] },
        [
          makeMr({
            target_branch: 'develop',
            project_path: 'desenvolvimento/flex-platform',
          }),
        ],
        null,
        true,
      ).gate.allowed,
    ).toBe(false);
  });

  it('flex-platform mergeia mesmo com tags FE/BE legadas', () => {
    const result = evaluateTaskMergeReadiness(
      {
        name: '[Homologação em Massa 26.9] fix',
        tags: [{ name: 'cr-front-end-ok', tag_fg: '', tag_bg: '' }],
      },
      [makeMr({ project_path: 'desenvolvimento/flex-platform' })],
      null,
      true,
    );
    expect(result.model).toBe('new');
    expect(result.gate.allowed).toBe(true);
  });

  it('aceita revert de Homologação em Massa mirando develop', () => {
    const result = evaluateTaskMergeReadiness(
      { name: '[Homologação em Massa 26.9] contador Kanban', tags: [] },
      [
        makeMr({
          title: 'revert: remove contador Kanban indevido do develop (Homologação em Massa)',
          source_branch: 'fix/17tmpu8jguu-revert-contador-kanban-develop',
          target_branch: 'develop',
          project_path: 'desenvolvimento/flex-platform',
        }),
      ],
      null,
      true,
    );
    expect(result.baseOk).toBe(true);
    expect(result.baseMismatch).toBeNull();
    expect(result.gate.allowed).toBe(true);
  });

  it('bloqueia MR behind', () => {
    expect(
      evaluateTaskMergeReadiness(
        { name: '[Homologação em Massa 26.9] fix', tags: [] },
        [
          makeMr({
            synced: false,
            detailed_merge_status: 'need_rebase',
            project_path: 'desenvolvimento/flex-platform',
          }),
        ],
        null,
        true,
      ).gate.allowed,
    ).toBe(false);
  });

  it('híbrido: preferir flex-platform mesmo com mrId de repo legado na URL', () => {
    const platform = makeMr({
      id: 141,
      iid: 141,
      project_path: 'desenvolvimento/flex-platform',
      source_branch: 'feat/sla-sem-carteira-monorepo',
      target_branch: 'develop',
      web_url:
        'https://git.g4flex.com.br:8081/desenvolvimento/flex-platform/-/merge_requests/141',
    });
    const legacy = makeMr({
      id: 467,
      iid: 467,
      project_path: 'desenvolvimento/crm-service',
      source_branch: 'feat/sla-carteira-nula-crm',
      target_branch: 'main',
      web_url:
        'https://git.g4flex.com.br:8081/desenvolvimento/crm-service/-/merge_requests/467',
    });
    const result = evaluateTaskMergeReadiness(
      {
        name: 'OUT006-[ATIVAÇÃO] Possibilitar SLA sem Carteira',
        tags: [{ name: 'cr-front-end-corrigir', tag_fg: '', tag_bg: '' }],
      },
      [platform, legacy],
      467,
      true,
    );
    expect(result.model).toBe('new');
    expect(result.primaryMr?.iid).toBe(141);
    expect(result.baseOk).toBe(true);
    expect(result.gate.allowed).toBe(true);
  });

  it('pnpm-audit e clickup-on-pipeline-fail não bloqueiam o merge nem contam como falha', () => {
    const warningOnly = evaluateTaskMergeReadiness(
      { name: '[Homologação em Massa 26.9] fix', tags: [] },
      [
        makeMr({
          project_path: 'desenvolvimento/flex-platform',
          pipeline: {
            id: 9,
            status: 'failed',
            web_url: '',
            jobs: [
              { id: 1, name: 'unit-tests', stage: 'test', status: 'success' },
              { id: 2, name: 'pnpm-audit', stage: 'audit', status: 'failed' },
              { id: 3, name: 'clickup-on-pipeline-fail', stage: 'notify', status: 'failed' },
            ],
          },
        }),
      ],
      null,
      true,
    );
    expect(warningOnly.pipelineOk).toBe(true);
    expect(warningOnly.gate.allowed).toBe(true);

    const realFailure = evaluateTaskMergeReadiness(
      { name: '[Homologação em Massa 26.9] fix', tags: [] },
      [
        makeMr({
          project_path: 'desenvolvimento/flex-platform',
          pipeline: {
            id: 10,
            status: 'failed',
            web_url: '',
            jobs: [
              { id: 1, name: 'unit-tests', stage: 'test', status: 'failed' },
              { id: 2, name: 'pnpm-audit', stage: 'audit', status: 'failed' },
            ],
          },
        }),
      ],
      null,
      true,
    );
    expect(realFailure.pipelineOk).toBe(false);
    expect(realFailure.gate.allowed).toBe(false);
  });
});
