import { describe, it, expect } from 'vitest';
import { buildCrActionContext } from '../crActionContext';

describe('buildCrActionContext', () => {
  it('copies cheap metadata from task and mr', () => {
    const meta = buildCrActionContext({
      task: {
        id: 't1',
        custom_id: 'OUT-1',
        name: 'Bug',
        url: 'https://app.clickup.com/t/t1',
      },
      mr: {
        iid: 42,
        web_url: 'https://git.example/desenvolvimento/flex-platform/-/merge_requests/42',
        project_path: 'desenvolvimento/flex-platform',
        source_branch: 'fix/x',
        target_branch: 'develop',
        diff_stats: { additions: 4, deletions: 1, files_changed: 2 },
        pipeline: { id: 1, status: 'success', web_url: '' },
      },
    });

    expect(meta).toMatchObject({
      taskId: 't1',
      taskCustomId: 'OUT-1',
      clickupUrl: 'https://app.clickup.com/t/t1',
      mrIid: 42,
      projectPath: 'desenvolvimento/flex-platform',
      projectName: 'flex-platform',
      sourceBranch: 'fix/x',
      targetBranch: 'develop',
      pipelineStatus: 'success',
      changeSize: { files: 2, additions: 4, deletions: 1 },
    });
  });
});
