import { http, HttpResponse } from 'msw';
import { mockClickUpTasks } from './mockTasks';
import { mockGitLabMRs, mockMRDiffs, mockMRPipelines } from './mockMRs';

const mockViewedFilesStore = new Map<number, Set<string>>();

export const handlers = [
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
    const pipeline = mockMRPipelines[mrIid] || {
      id: 9900 + mrIid,
      status: 'success',
      web_url: `https://gitlab.g4.com/front/flex-case/-/pipelines/${9900 + mrIid}`,
      ref: 'master',
      sha: 'abc1234',
      duration: 120,
      jobs: [
        { id: 1, name: 'lint', stage: 'test', status: 'success', duration: 40 },
        { id: 2, name: 'unit-tests', stage: 'test', status: 'success', duration: 80 },
      ],
    };
    return HttpResponse.json(pipeline);
  }),

  http.post('*/api/gitlab/mrs/:mrIid/approve', ({ params }) => {
    const mrIid = Number(params.mrIid);
    return HttpResponse.json({ approved: true, mrIid });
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

