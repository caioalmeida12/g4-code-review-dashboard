import { http, HttpResponse } from 'msw';
import { mockClickUpTasks } from './mockTasks';
import { mockGitLabMRs, mockMRDiffs, mockMRPipelines } from './mockMRs';
import { mockCrActionsResponse } from './mockActivity';
import type { CrActionType } from '../../types/crAction';
import { buildCrActionStats, filterCrActions } from '../../utils/crActionStats';
import { DEFAULT_BRANCH_MAP_RULES, type BranchMapConfig, type BranchMapRule } from '../../types/branchMap';

const mockViewedFilesStore = new Map<number, Set<string>>();

function defaultBranchMap(): BranchMapConfig {
  return {
    rules: DEFAULT_BRANCH_MAP_RULES.map((rule) => ({ ...rule, branches: [...rule.branches] })),
    updatedAt: '2026-12-02T00:00:00.000Z',
    sourceNote: 'Mapa vigente (02/12/2026)',
  };
}

let mockBranchMap = defaultBranchMap();

export function resetMockBranchMap(): void {
  mockBranchMap = defaultBranchMap();
}

export function clearMockViewedFilesStore(): void {
  mockViewedFilesStore.clear();
}

export const handlers = [
  http.get('*/api/cr-actions', ({ request }) => {
    const url = new URL(request.url);
    const filters = {
      days: Number(url.searchParams.get('days') || 7),
      action: (url.searchParams.get('action') || '') as CrActionType | '',
      q: url.searchParams.get('q') || '',
    };
    const entries = filterCrActions(
      mockCrActionsResponse.entries,
      filters,
      new Date('2026-11-09T18:00:00.000Z'),
    );
    return HttpResponse.json({
      ...mockCrActionsResponse,
      entries,
      stats: buildCrActionStats(entries, '2026-11-09'),
      meta: {
        ...mockCrActionsResponse.meta,
        days: filters.days || 7,
      },
    });
  }),

  http.get('*/api/config/branch-map', () => HttpResponse.json(mockBranchMap)),

  http.put('*/api/config/branch-map', async ({ request }) => {
    const body = (await request.json()) as { rules?: BranchMapRule[]; sourceNote?: string };
    if (!Array.isArray(body.rules) || body.rules.length === 0) {
      return HttpResponse.json({ error: 'rules inválidas' }, { status: 400 });
    }
    mockBranchMap = {
      rules: body.rules,
      updatedAt: '2026-12-07T12:00:00.000Z',
      sourceNote: body.sourceNote,
    };
    return HttpResponse.json(mockBranchMap);
  }),

  http.delete('*/api/config/branch-map', () => {
    mockBranchMap = defaultBranchMap();
    return HttpResponse.json(mockBranchMap);
  }),

  http.post('*/api/cr-actions', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      entry: {
        id: 'mock-new',
        timestamp: '2026-11-09T18:00:00.000Z',
        ...body,
      },
    });
  }),

  http.get('*/api/clickup/tasks/by-ids', ({ request }) => {
    const url = new URL(request.url);
    const ids = new Set((url.searchParams.get('ids') || '').split(',').filter(Boolean));
    const tasks = mockClickUpTasks.filter(
      (task) => ids.has(task.id) || (task.custom_id ? ids.has(task.custom_id) : false),
    );
    return HttpResponse.json(tasks);
  }),

  http.get('*/api/clickup/tasks', ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');

    let tasks = [...mockClickUpTasks];

    if (status && status !== 'all') {
      const statusMap: Record<string, string> = {
        'code-review': 'code review',
        qa: 'qa',
        correcao: 'em correção',
        aprovado: 'aprovado',
      };
      const targetStatus = statusMap[status] || status;
      tasks = tasks.filter(
        (task) => task.status.status.toLowerCase() === targetStatus.toLowerCase()
      );
    }

    return HttpResponse.json(tasks);
  }),

  http.get('*/api/gitlab/tasks/:taskId/mrs', ({ params }) => {
    const taskId = String(params.taskId);
    const mrs = mockGitLabMRs[taskId] || [];
    return HttpResponse.json(mrs);
  }),

  http.get('*/api/gitlab/mrs/:mrIid/diffs', ({ params }) => {
    const mrIid = Number(params.mrIid);
    const diffs = mockMRDiffs[mrIid] || [];
    return HttpResponse.json(diffs);
  }),

  http.get('*/api/gitlab/jobs/:jobId/trace', ({ params }) => {
    return HttpResponse.json({
      jobId: Number(params.jobId),
      isInfraError: false,
    });
  }),

  http.get('*/api/gitlab/mrs/:mrIid/pipeline', ({ params }) => {
    const mrIid = Number(params.mrIid);
    const pipeline = mockMRPipelines[mrIid];
    if (!pipeline) {
      return new HttpResponse(null, { status: 404 });
    }
    return HttpResponse.json(pipeline);
  }),

  http.post('*/api/gitlab/mrs/:mrIid/approve', ({ params }) => {
    const mrIid = Number(params.mrIid);
    return HttpResponse.json({ approved: true, mrIid });
  }),

  http.post('*/api/gitlab/mrs/:mrIid/pipeline/retry', ({ params }) => {
    const mrIid = Number(params.mrIid);
    return HttpResponse.json({ success: true, mrIid, status: 'pending' });
  }),

  http.post('*/api/gitlab/mrs/:mrIid/merge', async ({ params, request }) => {
    const mrIid = Number(params.mrIid);
    const body = (await request.json().catch(() => ({}))) as {
      squash?: boolean;
      taskTags?: unknown[];
    };
    return HttpResponse.json({
      success: true,
      merged: true,
      mrIid,
      squash: body.squash !== false,
    });
  }),

  http.post('*/api/clickup/tasks/:taskId/tags/:tag', ({ params }) => {
    const taskId = String(params.taskId);
    const tag = String(params.tag);
    return HttpResponse.json({ success: true, taskId, tag });
  }),

  http.put('*/api/clickup/tasks/:taskId/status', async ({ params, request }) => {
    const taskId = String(params.taskId);
    const body = (await request.json()) as { status: string };
    return HttpResponse.json({ success: true, taskId, status: body.status });
  }),

  http.get('*/api/clickup/tasks/:taskId/comments', ({ params }) => {
    const taskId = String(params.taskId);
    return HttpResponse.json([
      {
        id: `mock-comment-${taskId}`,
        text: 'Prova: teste vermelho→verde e print do fluxo.',
        date: '1700000000000',
        user: 'dev',
        images: [
          {
            id: `mock-img-${taskId}`,
            name: 'prova.png',
            url: 'https://placehold.co/320x180/png?text=prova',
            thumbnailUrl: 'https://placehold.co/320x180/png?text=prova',
            caption: 'Antes: checkbox marcado ao reabrir o relatório',
          },
          {
            id: `mock-img-${taskId}-b`,
            name: 'prova-2.png',
            url: 'https://placehold.co/320x180/png?text=prova-2',
            thumbnailUrl: 'https://placehold.co/320x180/png?text=prova-2',
            caption: 'Depois: checkbox permanece desmarcado',
          },
        ],
      },
    ]);
  }),

  http.post('*/api/clickup/tasks/:taskId/comments', async ({ params, request }) => {
    const taskId = String(params.taskId);
    const body = (await request.json()) as { commentText?: string };
    return HttpResponse.json({
      success: true,
      taskId,
      commentText: body.commentText || 'Corrigir pipeline front-end',
    });
  }),

  http.get('*/api/gitlab/mrs/:mrIid/comments', () => {
    return HttpResponse.json([]);
  }),

  http.post('*/api/gitlab/mrs/:mrIid/comments', async ({ request }) => {
    const body = (await request.json()) as any;
    return HttpResponse.json({ success: true, discussion: { id: 'disc-1', body } });
  }),

  http.get('*/api/gitlab/mrs/:mrIid/viewed-files', ({ params }) => {
    const mrIid = Number(params.mrIid);
    const set = mockViewedFilesStore.get(mrIid) || new Set<string>();
    return HttpResponse.json({ viewedFiles: Array.from(set) });
  }),

  http.post('*/api/gitlab/mrs/:mrIid/viewed-files', async ({ params, request }) => {
    const mrIid = Number(params.mrIid);
    const body = (await request.json()) as { filePath: string; viewed?: boolean };
    if (!mockViewedFilesStore.has(mrIid)) {
      mockViewedFilesStore.set(mrIid, new Set());
    }
    const set = mockViewedFilesStore.get(mrIid)!;
    if (body.filePath) {
      if (body.viewed !== false) {
        set.add(body.filePath);
      } else {
        set.delete(body.filePath);
      }
    }
    return HttpResponse.json({
      success: true,
      mrIid,
      filePath: body.filePath,
      viewed: body.viewed !== false,
      viewedFiles: Array.from(set),
    });
  }),
];

