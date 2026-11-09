import type { CrActionResponse } from '../../types/crAction';

export const mockCrActionsResponse: CrActionResponse = {
  entries: [
    {
      id: '1',
      timestamp: '2026-11-09T16:15:31.862Z',
      action: 'devolver',
      taskId: 'task-1',
      taskCustomId: 'OUT-100',
      taskName: 'Filtro de equipe em campanhas',
      detail: 'base_errada',
    },
    {
      id: '2',
      timestamp: '2026-11-09T14:43:10.271Z',
      action: 'approve_mr',
      taskId: 'task-2',
      taskCustomId: 'OUT-101',
      taskName: 'Monitoria no relatório',
      mrIid: 22,
    },
    {
      id: '3',
      timestamp: '2026-11-08T18:29:46.071Z',
      action: 'flush_advance',
      taskId: 'task-2',
      taskCustomId: 'OUT-101',
      taskName: 'Monitoria no relatório',
      detail: 'Movida para QA (1 MR(s))',
    },
  ],
  stats: {
    total: 3,
    todayTotal: 2,
    uniqueTasks: 2,
    byAction: {
      devolver: 1,
      approve_mr: 1,
      flush_advance: 1,
    },
    tasksTouched: [
      {
        taskId: 'task-1',
        taskCustomId: 'OUT-100',
        taskName: 'Filtro de equipe em campanhas',
        actionCount: 1,
        lastAction: 'devolver',
        lastTimestamp: '2026-11-09T16:15:31.862Z',
      },
      {
        taskId: 'task-2',
        taskCustomId: 'OUT-101',
        taskName: 'Monitoria no relatório',
        actionCount: 2,
        lastAction: 'approve_mr',
        lastTimestamp: '2026-11-09T14:43:10.271Z',
      },
    ],
  },
  meta: {
    days: 7,
    storePath: '/mock/.data/cr-actions.jsonl',
    from: '2026-11-03',
    to: '2026-11-09',
  },
};
