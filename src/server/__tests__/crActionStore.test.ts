import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  appendCrAction,
  buildCrActionResponse,
  loadCrActions,
  parseCrActionLine,
} from '../crActionStore';

describe('crActionStore', () => {
  let dir: string;
  let storePath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cr-actions-'));
    storePath = path.join(dir, 'cr-actions.jsonl');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('parses valid lines and rejects invalid ones', () => {
    expect(
      parseCrActionLine(
        JSON.stringify({
          id: 'a1',
          timestamp: '2026-11-09T10:00:00.000Z',
          action: 'approve_mr',
          taskId: 't1',
        }),
      )?.taskId,
    ).toBe('t1');
    expect(parseCrActionLine('{broken')).toBeNull();
    expect(parseCrActionLine(JSON.stringify({ action: 'nope' }))).toBeNull();
  });

  it('persists and reloads rich action metadata', () => {
    const saved = appendCrAction(
      {
        action: 'merge_mr',
        taskId: '17tmpu8jgnt',
        taskCustomId: 'NOV000-1',
        taskName: 'Fix filtro',
        clickupUrl: 'https://app.clickup.com/t/17tmpu8jgnt',
        mrIid: 134,
        mrUrl: 'https://git.example/desenvolvimento/flex-platform/-/merge_requests/134',
        projectPath: 'desenvolvimento/flex-platform',
        projectName: 'flex-platform',
        sourceBranch: 'fix/foo',
        targetBranch: 'develop',
        pipelineStatus: 'success',
        squash: true,
        changeSize: { files: 3, additions: 40, deletions: 12 },
        appsTouched: [
          { app: 'apps/flex-case-front-end', files: 2, additions: 30, deletions: 10 },
          { app: 'packages/ui', files: 1, additions: 10, deletions: 2 },
        ],
        tagsApplied: ['cr-ok'],
        detail: 'squash',
      },
      { storePath, now: new Date('2026-11-09T12:00:00.000Z') },
    );

    expect(saved.clickupUrl).toBe('https://app.clickup.com/t/17tmpu8jgnt');
    expect(saved.mrUrl).toContain('/merge_requests/134');
    expect(saved.projectPath).toBe('desenvolvimento/flex-platform');
    expect(saved.appsTouched?.[0].app).toBe('apps/flex-case-front-end');

    const [loaded] = loadCrActions(storePath);
    expect(loaded.clickupUrl).toBe(saved.clickupUrl);
    expect(loaded.mrUrl).toBe(saved.mrUrl);
    expect(loaded.projectPath).toBe(saved.projectPath);
    expect(loaded.projectName).toBe('flex-platform');
    expect(loaded.sourceBranch).toBe('fix/foo');
    expect(loaded.targetBranch).toBe('develop');
    expect(loaded.pipelineStatus).toBe('success');
    expect(loaded.squash).toBe(true);
    expect(loaded.changeSize).toEqual({ files: 3, additions: 40, deletions: 12 });
    expect(loaded.appsTouched).toEqual(saved.appsTouched);
    expect(loaded.tagsApplied).toEqual(['cr-ok']);
  });

  it('appends actions and builds filtered response', () => {
    appendCrAction(
      {
        action: 'devolver',
        taskId: 't2',
        taskCustomId: 'OUT-2',
        taskName: 'Bug',
        detail: 'base_errada',
      },
      { storePath, now: new Date('2026-11-09T11:00:00.000Z') },
    );
    appendCrAction(
      {
        action: 'approve_mr',
        taskId: 't1',
        taskCustomId: 'OUT-1',
        mrIid: 12,
      },
      { storePath, now: new Date('2026-11-09T12:00:00.000Z') },
    );

    expect(loadCrActions(storePath)).toHaveLength(2);

    const response = buildCrActionResponse(
      { days: 7, action: 'approve_mr' },
      { storePath, now: new Date('2026-11-09T18:00:00.000Z') },
    );
    expect(response.entries).toHaveLength(1);
    expect(response.entries[0].taskCustomId).toBe('OUT-1');
    expect(response.stats.total).toBe(1);
    expect(response.meta.storePath).toBe(storePath);
  });
});
