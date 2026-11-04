import type { GitLabMR, MRFileDiff } from '../../types/mr';

export const mockGitLabMRs: Record<string, GitLabMR[]> = {
  'task-legacy-fe': [
    {
      id: 101,
      iid: 101,
      project_id: 42,
      title: 'Fix: legado FE',
      description: '',
      state: 'opened',
      web_url: 'https://gitlab.g4.com/front/flex-case/-/merge_requests/101',
      source_branch: 'fix/LEG001-master',
      target_branch: 'develop',
      author: { name: 'Caio Santos', username: 'caio.santos' },
      pipeline: {
        id: 9901,
        status: 'success',
        web_url: 'https://gitlab.g4.com/front/flex-case/-/pipelines/9901',
        jobs: [],
      },
    },
  ],
  'task-1': [
    {
      id: 101,
      iid: 101,
      project_id: 42,
      title: 'Fix: resolver socket timeout em conexões keep-alive',
      description: 'Aumentado timeout do socket para 60s e adicionada reconexão automática.',
      state: 'opened',
      web_url: 'https://gitlab.g4.com/front/flex-case/-/merge_requests/101',
      source_branch: 'fix/JUL000-corrigir-socket-timeout-master',
      target_branch: 'develop',
      has_conflicts: false,
      detailed_merge_status: 'mergeable',
      synced: true,
      discussions_resolved: true,
      unresolved_discussions_count: 0,
      author: {
        name: 'Caio Santos',
        username: 'caio.santos',
      },
      pipeline: {
        id: 9901,
        status: 'success',
        web_url: 'https://gitlab.g4.com/front/flex-case/-/pipelines/9901',
        ref: 'fix/JUL000-corrigir-socket-timeout-master',
        sha: '7f9a12c',
        duration: 387,
        jobs: [
          { id: 1, name: 'setup-deps', stage: 'prepare', status: 'success', duration: 32, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/1' },
          { id: 2, name: 'eslint-check', stage: 'lint', status: 'success', duration: 45, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/2' },
          { id: 3, name: 'unit-tests', stage: 'test', status: 'success', duration: 110, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/3' },
          { id: 4, name: 'build-app', stage: 'build', status: 'success', duration: 140, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/4' },
          { id: 5, name: 'deploy-staging', stage: 'deploy', status: 'success', duration: 60, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/5' },
        ],
      },
      diff_stats: {
        additions: 45,
        deletions: 12,
        files_changed: 3,
      },
    },
  ],
  'task-2': [
    {
      id: 102,
      iid: 102,
      project_id: 42,
      title: 'Feat: adicionar filtro por intervalo de datas no Dashboard',
      description: 'Componente DateRangePicker com nuqs.',
      state: 'opened',
      web_url: 'https://gitlab.g4.com/front/flex-case/-/merge_requests/102',
      source_branch: 'feat/JUL002-date-range-filter',
      target_branch: 'develop',
      author: {
        name: 'Ana Silva',
        username: 'ana.silva',
      },
      pipeline: {
        id: 9902,
        status: 'running',
        web_url: 'https://gitlab.g4.com/front/flex-case/-/pipelines/9902',
        ref: 'feat/JUL002-date-range-filter',
        sha: 'b32c81d',
        duration: 180,
        jobs: [
          { id: 10, name: 'setup-deps', stage: 'prepare', status: 'success', duration: 28 },
          { id: 11, name: 'eslint-check', stage: 'lint', status: 'success', duration: 42 },
          { id: 12, name: 'unit-tests', stage: 'test', status: 'running', duration: 60 },
          { id: 13, name: 'build-app', stage: 'build', status: 'pending' },
        ],
      },
      diff_stats: {
        additions: 120,
        deletions: 15,
        files_changed: 5,
      },
    },
  ],
};

export const mockMRPipelines: Record<number, import('../../types/mr').PipelineDetail> = {
  101: {
    id: 9901,
    status: 'success',
    web_url: 'https://gitlab.g4.com/front/flex-case/-/pipelines/9901',
    ref: 'fix/JUL000-corrigir-socket-timeout-master',
    sha: '7f9a12c',
    duration: 387,
    created_at: '2026-07-30T10:15:00Z',
    user: {
      name: 'Caio Santos',
      username: 'caio.santos',
    },
    jobs: [
      { id: 1, name: 'setup-deps', stage: 'prepare', status: 'success', duration: 32, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/1' },
      { id: 2, name: 'eslint-check', stage: 'lint', status: 'success', duration: 45, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/2' },
      { id: 3, name: 'unit-tests', stage: 'test', status: 'success', duration: 110, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/3' },
      { id: 4, name: 'build-app', stage: 'build', status: 'success', duration: 140, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/4' },
      { id: 5, name: 'deploy-staging', stage: 'deploy', status: 'success', duration: 60, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/5' },
    ],
  },
  102: {
    id: 9902,
    status: 'failed',
    web_url: 'https://gitlab.g4.com/front/flex-case/-/pipelines/9902',
    ref: 'feat/JUL002-date-range-filter',
    sha: 'b32c81d',
    duration: 180,
    created_at: '2026-07-30T11:00:00Z',
    user: {
      name: 'Ana Silva',
      username: 'ana.silva',
    },
    jobs: [
      { id: 10, name: 'setup-deps', stage: 'prepare', status: 'success', duration: 28, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/10' },
      { id: 11, name: 'eslint-check', stage: 'lint', status: 'success', duration: 42, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/11' },
      { id: 12, name: 'unit-tests', stage: 'test', status: 'failed', duration: 60, web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/12' },
      { id: 13, name: 'build-app', stage: 'build', status: 'canceled', web_url: 'https://gitlab.g4.com/front/flex-case/-/jobs/13' },
    ],
  },
};

export const mockMRDiffs: Record<number, MRFileDiff[]> = {
  101: [
    {
      old_path: 'src/services/socket.js',
      new_path: 'src/services/socket.js',
      new_file: false,
      renamed_file: false,
      deleted_file: false,
      diff: `@@ -15,6 +15,9 @@ function createSocketConnection() {
-  socket.setTimeout(5000);
+  socket.setTimeout(60000);
+  socket.setKeepAlive(true, 30000);
+  // Adicionada reconexão reativa
+  setupSocketHeartbeat(socket);
}`,
    },
  ],
};
