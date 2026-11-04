import { describe, it, expect, beforeEach } from 'vitest';
import {
  setDiffReviewedInSession,
  isDiffReviewedInSession,
  clearDiffReviewSession,
  areAllMrsDiffReviewedInSession,
} from '../diffReviewSession';

describe('diffReviewSession', () => {
  beforeEach(() => {
    clearDiffReviewSession();
  });

  it('marca diff revisado por task+MR e não vaza para outra MR', () => {
    setDiffReviewedInSession('task-1', 10, true);
    expect(isDiffReviewedInSession('task-1', 10)).toBe(true);
    expect(isDiffReviewedInSession('task-1', 11)).toBe(false);
    expect(isDiffReviewedInSession('task-2', 10)).toBe(false);
  });

  it('desmarca diff da MR', () => {
    setDiffReviewedInSession('task-1', 10, true);
    setDiffReviewedInSession('task-1', 10, false);
    expect(isDiffReviewedInSession('task-1', 10)).toBe(false);
  });

  it('exige todas as MRs da task atestadas para o flush', () => {
    setDiffReviewedInSession('task-1', 10, true);
    expect(areAllMrsDiffReviewedInSession('task-1', [10, 11])).toBe(false);
    setDiffReviewedInSession('task-1', 11, true);
    expect(areAllMrsDiffReviewedInSession('task-1', [10, 11])).toBe(true);
    expect(areAllMrsDiffReviewedInSession('task-1', [])).toBe(false);
  });
});
