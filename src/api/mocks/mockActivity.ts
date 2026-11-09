import type { ActivityResponse } from '../../types/activity';

export const mockActivityResponse: ActivityResponse = {
  entries: [
    {
      timestamp: '2026-11-09T16:15:31.862Z',
      agent: 'Cursor',
      description: 'Página de histórico + dashboard no CR Web',
      tag: 'feature',
      status: 'started',
      task_ref: 'cr-web-activity-dashboard',
      files: [],
      summary: '',
    },
    {
      timestamp: '2026-11-09T14:43:10.271Z',
      agent: 'Cursor',
      description: 'Investigação do bug monitoria ausente concluída',
      tag: 'bugfix',
      status: 'completed',
      task_ref: '17tmpu8hkv2-monitoria-qualidade-relatorio',
      files: [{ path: 'apps/flex-case-front-end/src/views/Report/Omnichannel/Performance/qualityMonitoring.ts', action: 'read', reason: 'Lógica do fix' }],
      summary: 'Causa raiz mapeada; pronto para implementação.',
    },
    {
      timestamp: '2026-11-06T18:29:46.071Z',
      agent: 'Cursor',
      description: 'Triagem 17tmpu8h8eg e 17tmpu8hcgf em Correção',
      tag: 'bugfix',
      status: 'interrupted',
      task_ref: '17tmpu8h8eg+17tmpu8hcgf',
      files: [],
      summary: 'Aguardando qual atacar primeiro.',
    },
  ],
  stats: {
    total: 3,
    byStatus: {
      started: 1,
      completed: 1,
      interrupted: 1,
      blocked: 0,
    },
    byTag: {
      feature: 1,
      bugfix: 2,
    },
    byAgent: {
      Cursor: 3,
    },
    openTaskRefs: [
      {
        task_ref: 'cr-web-activity-dashboard',
        description: 'Página de histórico + dashboard no CR Web',
        timestamp: '2026-11-09T16:15:31.862Z',
        tag: 'feature',
        agent: 'Cursor',
      },
    ],
    todayTotal: 2,
  },
  meta: {
    days: 7,
    logsDir: '/mock/gch/logs',
    from: '2026-11-03',
    to: '2026-11-09',
  },
};
