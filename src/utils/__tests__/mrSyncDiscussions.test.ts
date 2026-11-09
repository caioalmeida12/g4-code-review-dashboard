import { describe, it, expect } from 'vitest';
import { isMrSyncedToTarget, hasUnresolvedDiscussions } from '../mrUtils';

describe('isMrSyncedToTarget', () => {
  it('considera synced quando mergeable sem rebase', () => {
    expect(
      isMrSyncedToTarget({
        detailed_merge_status: 'mergeable',
        has_conflicts: false,
      }),
    ).toBe(true);
  });

  it('não synced com need_rebase, conflict ou behind', () => {
    expect(isMrSyncedToTarget({ detailed_merge_status: 'need_rebase' })).toBe(false);
    expect(isMrSyncedToTarget({ has_conflicts: true })).toBe(false);
    expect(isMrSyncedToTarget({ detailed_merge_status: 'conflict' })).toBe(false);
    expect(isMrSyncedToTarget({ diverged_commits_count: 3 })).toBe(false);
  });
});

describe('hasUnresolvedDiscussions', () => {
  it('false quando não há discussions ou todas resolvidas', () => {
    expect(hasUnresolvedDiscussions([])).toBe(false);
    expect(
      hasUnresolvedDiscussions([{ notes: [{ resolvable: true, resolved: true }] }]),
    ).toBe(false);
    expect(hasUnresolvedDiscussions([{ notes: [{ resolvable: false }] }])).toBe(false);
  });

  it('true quando há note resolvable não resolvida', () => {
    expect(
      hasUnresolvedDiscussions([
        { notes: [{ resolvable: true, resolved: false, body: 'fix' }] },
      ]),
    ).toBe(true);
  });
});
