import { describe, it, expect } from 'vitest';
import { canFlushAdvanceTask } from '../canFlushAdvanceTask';

describe('canFlushAdvanceTask', () => {
  it('skip se prova não atestada', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: false,
        allDiffsReviewed: true,
        mrCount: 1,
        baseOk: true,
        synced: true,
        model: 'new',
        gateAllowed: true,
      }),
    ).toEqual({
      action: 'skip',
      reason: 'checklist_incomplete',
    });
  });

  it('skip se alguma MR sem diff revisado', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: true,
        allDiffsReviewed: false,
        mrCount: 2,
        baseOk: true,
        synced: true,
        model: 'old',
        gateAllowed: true,
      }),
    ).toEqual({
      action: 'skip',
      reason: 'checklist_incomplete',
    });
  });

  it('skip se não há MRs', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: true,
        allDiffsReviewed: false,
        mrCount: 0,
        baseOk: true,
        synced: true,
        model: 'new',
        gateAllowed: false,
      }),
    ).toEqual({
      action: 'skip',
      reason: 'no_mrs',
    });
  });

  it('modelo novo: auto-devolver quando base/sync inválidos', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: true,
        allDiffsReviewed: true,
        mrCount: 1,
        baseOk: false,
        synced: true,
        model: 'new',
        gateAllowed: false,
      }),
    ).toEqual({
      action: 'auto_return',
      reason: 'base_or_sync',
    });
  });

  it('advance quando checklist e gates ok', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: true,
        allDiffsReviewed: true,
        mrCount: 1,
        baseOk: true,
        synced: true,
        model: 'new',
        gateAllowed: true,
      }),
    ).toEqual({
      action: 'advance',
      reason: null,
    });
  });

  it('advance em repo separado (approveOnly) mesmo com merge gate fechado', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: true,
        allDiffsReviewed: true,
        mrCount: 2,
        baseOk: true,
        synced: true,
        model: 'new',
        gateAllowed: false,
        approveOnly: true,
      }),
    ).toEqual({
      action: 'advance',
      reason: null,
    });
  });

  it('skip gate_blocked quando merge gate fecha sem approveOnly', () => {
    expect(
      canFlushAdvanceTask({
        proofAttested: true,
        allDiffsReviewed: true,
        mrCount: 1,
        baseOk: true,
        synced: true,
        model: 'new',
        gateAllowed: false,
      }),
    ).toEqual({
      action: 'skip',
      reason: 'gate_blocked',
    });
  });
});
