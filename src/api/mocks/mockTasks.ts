import type { ClickUpTask } from '../../types/task';

export const mockClickUpTasks: ClickUpTask[] = [
  {
    id: 'task-1',
    custom_id: 'JUL001',
    name: 'FIX: socket timeout em conexões de longa duração',
    description: 'Corrigir socket timeout ao manter conexões abertas. MR: https://gitlab.g4.com/front/flex-case/-/merge_requests/101',
    status: {
      status: 'code review',
      color: '#ffaa00',
      type: 'custom',
    },
    date_created: '1722278400000',
    date_updated: '1722278400000',
    creator: {
      id: 101,
      username: 'Caio Santos',
      email: 'caio@g4.com',
    },
    assignees: [
      {
        id: 101,
        username: 'Caio Santos',
        email: 'caio@g4.com',
      },
    ],
    tags: [
      { name: 'front-end', tag_fg: '#ffffff', tag_bg: '#1890ff' },
      { name: '[FE] REVISAR', tag_fg: '#ffffff', tag_bg: '#fa8c16' },
    ],
    url: 'https://app.clickup.com/t/task-1',
    mr_urls: ['https://gitlab.g4.com/front/flex-case/-/merge_requests/101'],
    change_size: 2,
    files_changed: 1,
  },
  {
    id: 'task-legacy-fe',
    custom_id: 'LEG001',
    name: 'FIX: legado FE com tag cr-front-end',
    description: 'MR: https://gitlab.g4.com/front/flex-case/-/merge_requests/101',
    status: {
      status: 'code review',
      color: '#ffaa00',
      type: 'custom',
    },
    date_created: '1722278400000',
    date_updated: '1722278400000',
    creator: {
      id: 101,
      username: 'Caio Santos',
      email: 'caio@g4.com',
    },
    assignees: [
      {
        id: 101,
        username: 'Caio Santos',
        email: 'caio@g4.com',
      },
    ],
    tags: [
      { name: 'cr-front-end-ok', tag_fg: '#ffffff', tag_bg: '#52c41a' },
    ],
    url: 'https://app.clickup.com/t/task-legacy-fe',
    mr_urls: ['https://gitlab.g4.com/front/flex-case/-/merge_requests/101'],
    has_front_ok: true,
    change_size: 8,
    files_changed: 3,
  },
  {
    id: 'task-2',
    custom_id: 'JUL002',
    name: 'FEAT: Adicionar filtro por data no Dashboard',
    description: 'Permitir filtro por intervalo de datas. MR: https://gitlab.g4.com/front/flex-case/-/merge_requests/102',
    status: {
      status: 'qa',
      color: '#52c41a',
      type: 'custom',
    },
    date_created: '1722278400000',
    date_updated: '1722278400000',
    creator: {
      id: 102,
      username: 'Ana Silva',
      email: 'ana@g4.com',
    },
    assignees: [
      {
        id: 102,
        username: 'Ana Silva',
        email: 'ana@g4.com',
      },
    ],
    tags: [
      { name: 'front-end', tag_fg: '#ffffff', tag_bg: '#1890ff' },
      { name: '[FE] OK', tag_fg: '#ffffff', tag_bg: '#52c41a' },
    ],
    url: 'https://app.clickup.com/t/task-2',
    mr_urls: ['https://gitlab.g4.com/front/flex-case/-/merge_requests/102'],
    has_pipeline_failure: true,
    change_size: 15,
    files_changed: 4,
  },
  {
    id: 'task-3',
    custom_id: 'JUL003',
    name: 'FIX: Erro de alinhamento no header mobile',
    description: 'Corrigir CSS do header responsivo. MR: https://gitlab.g4.com/front/flex-case-front-end/-/merge_requests/103',
    status: {
      status: 'code review',
      color: '#ffaa00',
      type: 'custom',
    },
    date_created: '1722278400000',
    date_updated: '1722278400000',
    creator: {
      id: 103,
      username: 'Bruno Lima',
      email: 'bruno@g4.com',
    },
    assignees: [],
    tags: [{ name: 'front-end', tag_fg: '#ffffff', tag_bg: '#1890ff' }],
    url: 'https://app.clickup.com/t/task-3',
    mr_urls: ['https://gitlab.g4.com/front/flex-case-front-end/-/merge_requests/103'],
    has_conflicts: true,
    change_size: 25,
    files_changed: 6,
  },
];
