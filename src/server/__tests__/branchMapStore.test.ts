import { afterEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadBranchMap, resetBranchMap, saveBranchMap } from '../branchMapStore';
import { DEFAULT_BRANCH_MAP_RULES } from '../../types/branchMap';

describe('branchMapStore', () => {
  let dir: string;

  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('devolve o padrão quando não há arquivo e persiste o que foi salvo', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'branch-map-'));
    const storePath = path.join(dir, 'branch-map.json');
    const loaded = loadBranchMap(storePath);
    expect(loaded.rules.map((rule) => rule.id)).toEqual(DEFAULT_BRANCH_MAP_RULES.map((rule) => rule.id));
    expect(fs.existsSync(storePath)).toBe(false);

    const saved = saveBranchMap(
      {
        rules: [
          {
            id: 'custom',
            label: '[Antecipar 26.8]',
            matchType: 'prefix',
            pattern: '[Antecipar 26.8]',
            branches: ['release'],
            mismatchKind: 'antecipar_wrong_base',
          },
        ],
        sourceNote: 'teste',
      },
      { storePath, now: new Date('2026-12-07T15:00:00.000Z') },
    );
    expect(saved.updatedAt).toBe('2026-12-07T15:00:00.000Z');
    expect(loadBranchMap(storePath).rules[0]?.label).toBe('[Antecipar 26.8]');

    const restored = resetBranchMap(storePath);
    expect(restored.rules).toHaveLength(DEFAULT_BRANCH_MAP_RULES.length);
    expect(fs.existsSync(storePath)).toBe(false);
  });
});
