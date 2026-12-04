import { describe, it, expect } from 'vitest';
import { buildAppChangeStats, isFlexUcProjectPath, isMonorepoProjectPath } from '../monorepoAppStats';

describe('monorepoAppStats', () => {
  it('groups flex-platform paths by apps/* and packages/*', () => {
    const stats = buildAppChangeStats(
      [
        {
          new_path: 'apps/flex-api-ts/src/a.ts',
          old_path: 'apps/flex-api-ts/src/a.ts',
          diff: '+a\n+b\n-c\n',
        },
        {
          new_path: 'apps/flex-case-front-end/src/b.tsx',
          old_path: 'apps/flex-case-front-end/src/b.tsx',
          diff: '+x\n',
        },
        {
          new_path: 'packages/foo/index.ts',
          old_path: 'packages/foo/index.ts',
          diff: '+1\n+2\n-3\n-4\n',
        },
        {
          new_path: 'README.md',
          old_path: 'README.md',
          diff: '+docs\n',
        },
      ],
      { projectPath: 'desenvolvimento/flex-platform' },
    );

    expect(stats).toEqual([
      { app: 'apps/flex-api-ts', files: 1, additions: 2, deletions: 1 },
      { app: 'apps/flex-case-front-end', files: 1, additions: 1, deletions: 0 },
      { app: 'other', files: 1, additions: 1, deletions: 0 },
      { app: 'packages/foo', files: 1, additions: 2, deletions: 2 },
    ]);
  });

  it('uses project name as single bucket for non-monorepo MRs', () => {
    const stats = buildAppChangeStats(
      [
        {
          new_path: 'src/index.ts',
          old_path: 'src/index.ts',
          diff: '+one\n+two\n',
        },
        {
          new_path: 'src/util.ts',
          old_path: 'src/util.ts',
          diff: '-old\n',
        },
      ],
      { projectPath: 'desenvolvimento/crm-service' },
    );

    expect(stats).toEqual([
      { app: 'crm-service', files: 2, additions: 2, deletions: 1 },
    ]);
  });

  it('detects flex-uc and flex-platform monorepo paths', () => {
    expect(isMonorepoProjectPath('desenvolvimento/flex-platform')).toBe(true);
    expect(isMonorepoProjectPath('desenvolvimento/flex-uc')).toBe(true);
    expect(isFlexUcProjectPath('grupo/flex-uc')).toBe(true);
    expect(isMonorepoProjectPath('desenvolvimento/crm-service')).toBe(false);
  });
});
