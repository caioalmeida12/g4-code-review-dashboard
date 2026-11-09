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
      [makeMr()],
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
        [makeMr()],
      ).gate.allowed,
    ).toBe(false);
  });

  it('bloqueia legado (repo separado) e base errada', () => {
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
        [makeMr({ target_branch: 'develop' })],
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

  it('bloqueia MR behind', () => {
    expect(
      evaluateTaskMergeReadiness(
        { name: '[Homologação em Massa 26.9] fix', tags: [] },
        [makeMr({ synced: false, detailed_merge_status: 'need_rebase' })],
        null,
        true,
      ).gate.allowed,
    ).toBe(false);
  });
});
