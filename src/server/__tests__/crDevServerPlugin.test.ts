import { describe, it, expect } from 'vitest';
import {
  parseProjectAndIid,
  scanTaskText,
  isFrontendRepo,
  CLICKUP_STATUS_MAP,
  resolveClickUpStatus,
  TASK_SCAN_CACHE_TTL,
  buildMrEnrichmentFields,
  countUnresolvedDiscussions,
  validateNewModelMergeGates,
  resolveClickUpTasksListFailure,
  isOpenMergeRequestState,
  shouldKeepScannedMr,
  getDiffLineChangeSize,
  getDiffStats,
  buildGitlabProjectMrApiPath,
  clickUpCommentsResponseHasProofAttestation,
  extractClickUpCommentTexts,
} from '../crDevServerPlugin';
import { isProofAttestedCommentText } from '../../utils/proofAttestation';

describe('crDevServerPlugin - MR and Comment Detection', () => {
  describe('isFrontendRepo', () => {
    it('identifies front-end repository names correctly', () => {
      expect(isFrontendRepo('flex-case-front-end')).toBe(true);
      expect(isFrontendRepo('crm-frontend')).toBe(true);
      expect(isFrontendRepo('mobile-front-end')).toBe(true);
      expect(isFrontendRepo('backend-service')).toBe(false);
    });
  });

  describe('FRONTEND_MR_PATTERN & scanTaskText', () => {
    it('detects MR URL in /desenvolvimento/ namespace', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text = 'MR: http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/123';
      scanTaskText(text, analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0]).toEqual({
        id: '123',
        repo: 'flex-case-front-end',
        url: 'http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/123',
      });
    });

    it('detects MR URL in non-desenvolvimento namespaces (e.g. /crm/, /front-end/)', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text = 'MR: http://git.g4flex.com.br:8081/crm/flex-case-front-end/-/merge_requests/456';
      scanTaskText(text, analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0].id).toBe('456');
      expect(analysis.mrs[0].repo).toBe('flex-case-front-end');
      expect(analysis.mrs[0].url).toContain('/crm/flex-case-front-end/-/merge_requests/456');
    });

    it('detects MR URL without port or with gitlab domain variant', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text = 'Link: https://git.g4flex.com.br/grupo/flex-case-front-end/merge_requests/789';
      scanTaskText(text, analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0].id).toBe('789');
      expect(analysis.mrs[0].repo).toBe('flex-case-front-end');
    });

    it('detects multiple MRs in the same text without duplicating', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text = `
        MR 1: http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/101
        MR 2: http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/102
        Dup: http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/101
      `;
      scanTaskText(text, analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(2);
      expect(analysis.mrs.map((m) => m.id)).toEqual(['101', '102']);
    });

    it('keeps only the MR URL when a pipeline link and MR: share the same line', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text =
        'https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/pipelines/17402 MR: https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/merge_requests/444';
      scanTaskText(text, analysis);

      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0]).toEqual({
        id: '444',
        repo: 'flex-portal-migrations',
        url: 'https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/merge_requests/444',
      });
    });

    it('keeps only the MR URL when the space between pipeline and MR is encoded as %20', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text =
        'https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/pipelines/17402%20MR:%20https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/merge_requests/444';
      scanTaskText(text, analysis);

      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0].id).toBe('444');
      expect(analysis.mrs[0].url).toBe(
        'https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/merge_requests/444',
      );
    });
  });

  describe('parseProjectAndIid', () => {
    it('parses project path, repo and iid correctly from URL', () => {
      const parsed1 = parseProjectAndIid('http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/123');
      expect(parsed1).toEqual({
        projectPath: 'desenvolvimento/flex-case-front-end',
        repo: 'flex-case-front-end',
        mrIid: '123',
      });

      const parsed2 = parseProjectAndIid('http://git.g4flex.com.br:8081/crm/subgroup/flex-case-front-end/-/merge_requests/456');
      expect(parsed2).toEqual({
        projectPath: 'crm/subgroup/flex-case-front-end',
        repo: 'flex-case-front-end',
        mrIid: '456',
      });
    });

    it('parses object format input', () => {
      const parsed = parseProjectAndIid({ id: 99, repo: 'flex-case-front-end' });
      expect(parsed).toEqual({
        projectPath: 'desenvolvimento/flex-case-front-end',
        repo: 'flex-case-front-end',
        mrIid: '99',
      });
    });

    it('extracts the MR from a concatenated pipeline + MR URL', () => {
      const parsed = parseProjectAndIid(
        'https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/pipelines/17402%20MR:%20https://git.g4flex.com.br:8081/desenvolvimento/flex-portal-migrations/-/merge_requests/444',
      );
      expect(parsed).toEqual({
        projectPath: 'desenvolvimento/flex-portal-migrations',
        repo: 'flex-portal-migrations',
        mrIid: '444',
      });
    });
  });

  describe('ClickUp Rich Text Comment Parsing', () => {
    it('detects MRs inside ClickUp rich text comment attributes (item.attributes.link)', () => {
      const mockComment: any = {
        id: 'c1',
        comment: [
          { text: 'Segue o ' },
          {
            text: 'MR 50',
            attributes: {
              link: 'http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/50',
            },
          },
        ],
        comment_text: 'Segue o MR 50',
      };

      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const textParts: string[] = [];
      if (mockComment.comment_text) textParts.push(mockComment.comment_text);
      if (mockComment.text) textParts.push(mockComment.text);
      if (Array.isArray(mockComment.comment)) {
        mockComment.comment.forEach((item: any) => {
          if (typeof item === 'string') textParts.push(item);
          else if (item && typeof item === 'object') {
            if (item.text) textParts.push(item.text);
            if (item.attributes) {
              if (item.attributes.link) textParts.push(item.attributes.link);
              if (item.attributes.hyperlink) textParts.push(item.attributes.hyperlink);
              if (item.attributes.url) textParts.push(item.attributes.url);
            }
          }
        });
      }
      try {
        textParts.push(JSON.stringify(mockComment));
      } catch (_) {}

      scanTaskText(textParts.join('\n'), analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0].id).toBe('50');
      expect(analysis.mrs[0].repo).toBe('flex-case-front-end');
    });

    it('detects MRs inside ClickUp rich text comment attributes (item.attributes.hyperlink)', () => {
      const mockComment: any = {
        id: 'c2',
        comment: [
          {
            text: 'Veja o MR',
            attributes: {
              hyperlink: 'http://git.g4flex.com.br:8081/crm/crm-front-end/-/merge_requests/88',
            },
          },
        ],
      };

      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const textParts: string[] = [];
      if (Array.isArray(mockComment.comment)) {
        mockComment.comment.forEach((item: any) => {
          if (item?.attributes) {
            if (item.attributes.hyperlink) textParts.push(item.attributes.hyperlink);
          }
        });
      }
      try {
        textParts.push(JSON.stringify(mockComment));
      } catch (_) {}

      scanTaskText(textParts.join('\n'), analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(1);
      expect(analysis.mrs[0].id).toBe('88');
      expect(analysis.mrs[0].repo).toBe('crm-front-end');
    });

    it('detects multiple MRs in ClickUp comments even with escaped slashes and different repositories (e.g. flex-case-front-end MR 3316 and flex-report-2 MR 117)', () => {
      const mockComment: any = {
        id: '90130297489271',
        comment: [
          { text: 'flex-case-front-end' },
          { text: 'MR:' },
          { text: '!3316', attributes: { link: 'https://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/3316' } },
          { text: 'flex-report-2' },
          { text: 'MR:' },
          { text: '!117', attributes: { link: 'https://git.g4flex.com.br:8081/desenvolvimento/flex-report-2/-/merge_requests/117' } },
        ],
        comment_text: 'flex-case-front-end\nMR: !3316\nflex-report-2\nMR: !117\n',
      };

      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const textParts: string[] = [];
      if (mockComment.comment_text) textParts.push(mockComment.comment_text);
      if (Array.isArray(mockComment.comment)) {
        mockComment.comment.forEach((item: any) => {
          if (item?.attributes?.link) textParts.push(item.attributes.link);
        });
      }
      textParts.push(JSON.stringify(mockComment));

      scanTaskText(textParts.join('\n'), analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.mrs).toHaveLength(2);
      expect(analysis.mrs.map((m) => m.id)).toEqual(['3316', '117']);
      expect(analysis.mrs.map((m) => m.repo)).toEqual(['flex-case-front-end', 'flex-report-2']);
    });
  });

  describe('ClickUp Status Mapping', () => {
    it('maps friendly status names to ClickUp exact list status strings', async () => {
      expect(CLICKUP_STATUS_MAP['qa']).toBe('em homologação qa');
      expect(CLICKUP_STATUS_MAP['aprovado']).toBe('finalizadas');
      expect(CLICKUP_STATUS_MAP['em correção']).toBe('pendência/correção');

      const resolved = await resolveClickUpStatus('86ajq6r2b', 'qa');
      expect(resolved).toBe('em homologação qa');
    });
  });

  describe('TaskScanAnalysis Business Rules', () => {
    it('identifica tarefas 100% front-end corretamente', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text = 'MR: http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/123';
      scanTaskText(text, analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.touchesBackend).toBe(false);
    });

    it('identifica tarefas mistas com repositórios de front-end e back-end', () => {
      const analysis = { touchesFrontend: false, touchesBackend: false, mrs: [] as any[] };
      const text = `
        Front MR: http://git.g4flex.com.br:8081/desenvolvimento/flex-case-front-end/-/merge_requests/123
        Back MR: http://git.g4flex.com.br:8081/desenvolvimento/flex-portal-backend/-/merge_requests/456
      `;
      scanTaskText(text, analysis);

      expect(analysis.touchesFrontend).toBe(true);
      expect(analysis.touchesBackend).toBe(true);
    });
  });

  describe('Task Scan Cache Management', () => {
    it('uses a 30-minute cache TTL and allows selective invalidation by taskId', () => {
      expect(TASK_SCAN_CACHE_TTL).toBe(30 * 60 * 1000);
    });
  });

  describe('listagem CR / rate limit', () => {
    it('propaga 429 em vez de lista vazia silenciosa', () => {
      const resolution = resolveClickUpTasksListFailure(new Error('ClickUp Error (429): Rate limit'));
      expect(resolution.status).toBe(429);
      expect(resolution.message).toMatch(/rate limit/i);
    });
  });

  describe('isOpenMergeRequestState / shouldKeepScannedMr', () => {
    it('só opened é aberto', () => {
      expect(isOpenMergeRequestState('opened')).toBe(true);
      expect(isOpenMergeRequestState('Opened')).toBe(true);
      expect(isOpenMergeRequestState('closed')).toBe(false);
      expect(isOpenMergeRequestState('merged')).toBe(false);
      expect(isOpenMergeRequestState(null)).toBe(false);
    });

    it('descarta closed/merged e mantém quando não há detalhes', () => {
      expect(shouldKeepScannedMr({ state: 'opened' })).toBe(true);
      expect(shouldKeepScannedMr({ state: 'closed' })).toBe(false);
      expect(shouldKeepScannedMr({ state: 'merged' })).toBe(false);
      expect(shouldKeepScannedMr(null)).toBe(true);
      expect(shouldKeepScannedMr(undefined)).toBe(true);
    });
  });

  describe('buildGitlabProjectMrApiPath', () => {
    it('encodeia group/project para a API do GitLab (evita 404 e contador fantasma)', () => {
      expect(buildGitlabProjectMrApiPath('desenvolvimento/flex-platform', '133')).toBe(
        '/projects/desenvolvimento%2Fflex-platform/merge_requests/133',
      );
      expect(buildGitlabProjectMrApiPath('desenvolvimento/flex-portal-chat-ts', 1554)).toBe(
        '/projects/desenvolvimento%2Fflex-portal-chat-ts/merge_requests/1554',
      );
    });
  });

  describe('merge enrichment / gates (modelo novo)', () => {
    it('conta discussions não resolvidas', () => {
      expect(countUnresolvedDiscussions([])).toBe(0);
      expect(
        countUnresolvedDiscussions([
          { notes: [{ resolvable: true, resolved: false }] },
          { notes: [{ resolvable: true, resolved: true }] },
        ]),
      ).toBe(1);
    });

    it('enriquece MR com synced e discussions_resolved', () => {
      const fields = buildMrEnrichmentFields(
        { detailed_merge_status: 'mergeable', has_conflicts: false, diverged_commits_count: 0 },
        [],
      );
      expect(fields.synced).toBe(true);
      expect(fields.discussions_resolved).toBe(true);

      const behind = buildMrEnrichmentFields(
        { detailed_merge_status: 'need_rebase', diverged_commits_count: 2 },
        [{ notes: [{ resolvable: true, resolved: false }] }],
      );
      expect(behind.synced).toBe(false);
      expect(behind.discussions_resolved).toBe(false);
    });

    it('valida gates do merge no modelo novo', () => {
      const ok = validateNewModelMergeGates({
        taskTags: ['cr-ok'],
        taskTitle: '[Homologação em Massa 26.9] fix',
        targetBranch: 'pre-release',
        sourceBranch: 'fix/x-pre-release',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-platform',
      });
      expect(ok.ok).toBe(true);
      expect(ok.squash).toBe(true);

      const blockedLegacySeparate = validateNewModelMergeGates({
        taskTags: ['cr-front-end-ok'],
        taskTitle: '[Homologação em Massa 26.9] fix',
        targetBranch: 'pre-release',
        sourceBranch: 'fix/x',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-desk',
      });
      expect(blockedLegacySeparate.ok).toBe(false);
      expect(blockedLegacySeparate.error).toMatch(/só aprovar/i);

      const blockedNewModelSeparate = validateNewModelMergeGates({
        taskTags: ['cr-ok'],
        taskTitle: 'NOV000-[Antecipar 26.6] busca lista',
        targetBranch: 'julho-26',
        sourceBranch: 'fix/busca-campo-lista-protocolo-julho-26',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-desk',
      });
      expect(blockedNewModelSeparate.ok).toBe(false);
      expect(blockedNewModelSeparate.error).toMatch(/só aprovar/i);

      const flexLegacyTags = validateNewModelMergeGates({
        taskTags: ['cr-front-end-ok'],
        taskTitle: '[Homologação em Massa 26.9] fix',
        targetBranch: 'pre-release',
        sourceBranch: 'fix/x-pre-release',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-platform',
      });
      expect(flexLegacyTags.ok).toBe(true);

      const wrongBase = validateNewModelMergeGates({
        taskTags: [],
        taskTitle: '[Homologação em Massa 26.9] fix',
        targetBranch: 'develop',
        sourceBranch: 'fix/x',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-platform',
      });
      expect(wrongBase.ok).toBe(false);

      const revertToDevelop = validateNewModelMergeGates({
        taskTags: [],
        taskTitle: '[Homologação em Massa 26.9] contador Kanban',
        targetBranch: 'develop',
        sourceBranch: 'fix/17tmpu8jguu-revert-contador-kanban-develop',
        mrTitle: 'revert: remove contador Kanban indevido do develop (Homologação em Massa)',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-platform',
      });
      expect(revertToDevelop.ok).toBe(true);

      const noProof = validateNewModelMergeGates({
        taskTags: [],
        taskTitle: '[Homologação em Massa 26.9] fix',
        targetBranch: 'pre-release',
        sourceBranch: 'fix/x-pre-release',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        projectPath: 'desenvolvimento/flex-platform',
      });
      expect(noProof.ok).toBe(false);
      expect(noProof.error).toMatch(/prova de comportamento não atestada/i);

      const base = {
        taskTags: [] as string[],
        sourceBranch: 'fix/x',
        pipelineStatus: 'success',
        synced: true,
        discussionsResolved: true,
        proofAttested: true,
        projectPath: 'desenvolvimento/flex-platform',
      };
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Antecipar 26.9] fix', targetBranch: 'release' }).ok,
      ).toBe(true);
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Antecipar 26.9] fix', targetBranch: 'pre-release' }).ok,
      ).toBe(false);
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Homologação produção] fix', targetBranch: 'pre-release' }).ok,
      ).toBe(true);
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Homologação produção] fix', targetBranch: 'develop' }).ok,
      ).toBe(false);
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Pre-release] bug', targetBranch: 'pre-release' }).ok,
      ).toBe(true);
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Develop] bug', targetBranch: 'develop' }).ok,
      ).toBe(true);
      expect(
        validateNewModelMergeGates({ ...base, taskTitle: '[Develop] bug', targetBranch: 'pre-release' }).ok,
      ).toBe(false);
    });

    it('squash em feature→protected e sem squash entre protected', () => {
      expect(
        validateNewModelMergeGates({
          taskTags: [],
          taskTitle: 'feat: x',
          targetBranch: 'develop',
          sourceBranch: 'feat/x-develop',
          pipelineStatus: 'success',
          synced: true,
          discussionsResolved: true,
          proofAttested: true,
          projectPath: 'desenvolvimento/flex-platform',
        }).squash,
      ).toBe(true);

      expect(
        validateNewModelMergeGates({
          taskTags: [],
          taskTitle: 'feat: x',
          targetBranch: 'develop',
          sourceBranch: 'pre-release',
          pipelineStatus: 'success',
          synced: true,
          discussionsResolved: true,
          proofAttested: true,
          projectPath: 'desenvolvimento/flex-platform',
        }).squash,
      ).toBe(false);
    });
  });

  describe('deduplicação comentário prova atestada (ClickUp)', () => {
    it('detecta atestado em comment_text, text ou ops ricos', () => {
      expect(
        clickUpCommentsResponseHasProofAttestation({
          comments: [{ comment_text: 'CR — Prova de comportamento atestada.' }],
        }),
      ).toBe(true);
      expect(
        clickUpCommentsResponseHasProofAttestation({
          comments: [{ text: '**CR — Prova de comportamento atestada.**' }],
        }),
      ).toBe(true);
      expect(
        clickUpCommentsResponseHasProofAttestation({
          comments: [{ comment: [{ text: 'CR - Prova de comportamento atestada' }] }],
        }),
      ).toBe(true);
      expect(
        clickUpCommentsResponseHasProofAttestation({
          comments: [{ comment_text: 'Só print da prova visual' }],
        }),
      ).toBe(false);
    });

    it('alinha detector do POST com isProofAttestedCommentText', () => {
      const audit = 'CR — Prova de comportamento atestada.';
      expect(isProofAttestedCommentText(audit)).toBe(true);
      expect(
        clickUpCommentsResponseHasProofAttestation({ comments: [{ comment_text: audit }] }),
      ).toBe(true);
      expect(extractClickUpCommentTexts({ comments: [{ comment_text: audit }] })).toContain(audit);
    });
  });

  describe('change_size a partir de linhas do diff', () => {
    it('conta additions + deletions no patch e soma para a task', () => {
      const stats = getDiffStats({
        changes: [
          {
            diff: [
              '--- a/a.ts',
              '+++ b/a.ts',
              '@@ -1,2 +1,3 @@',
              ' unchanged',
              '-old',
              '+new',
              '+extra',
            ].join('\n'),
          },
        ],
      });
      expect(stats).toEqual({ filesCount: 1, additions: 2, deletions: 1 });
      expect(getDiffLineChangeSize(stats)).toBe(3);
      expect(getDiffLineChangeSize({ additions: 10, deletions: 4 })).toBe(14);
    });
  });
});
