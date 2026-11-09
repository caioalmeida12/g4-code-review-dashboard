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
