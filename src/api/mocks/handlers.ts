import { http, HttpResponse } from 'msw';
import { mockClickUpTasks } from './mockTasks';
import { mockGitLabMRs, mockMRDiffs, mockMRPipelines } from './mockMRs';
import { mockActivityResponse } from './mockActivity';
import type { ActivityEntry, ActivityStatus } from '../../types/activity';
import { buildActivityStats, filterActivityEntries } from '../../utils/activityStats';

const mockViewedFilesStore = new Map<number, Set<string>>();

export function clearMockViewedFilesStore(): void {
  mockViewedFilesStore.clear();
}

export const handlers = [
  http.get('*/api/activity', ({ request }) => {
    const url = new URL(request.url);
    const filters = {
      days: Number(url.searchParams.get('days') || 7),
      tag: url.searchParams.get('tag') || '',
      status: (url.searchParams.get('status') || '') as ActivityStatus | '',
      agent: url.searchParams.get('agent') || '',
      q: url.searchParams.get('q') || '',
    };
    const entries = filterActivityEntries(
      mockActivityResponse.entries as ActivityEntry[],
      filters,
    );
    return HttpResponse.json({
      ...mockActivityResponse,
      entries,
      stats: buildActivityStats(entries, '2026-11-09'),
      meta: {
        ...mockActivityResponse.meta,
        days: filters.days || 7,
      },
    });
  }),

  http.get('*/api/clickup/tasks', ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');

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

    if (search && search.trim() !== '') {
      const query = search.toLowerCase().trim();
      tasks = tasks.filter(
        (task) =>
          task.name.toLowerCase().includes(query) ||
          (task.custom_id && task.custom_id.toLowerCase().includes(query)) ||
          (task.description && task.description.toLowerCase().includes(query))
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

