export type FlushAdvanceAction = 'advance' | 'skip' | 'auto_return';

export type FlushAdvanceReason =
  | 'checklist_incomplete'
  | 'no_mrs'
  | 'base_or_sync'
  | 'gate_blocked'
  | null;

export interface FlushAdvanceInput {
  proofAttested: boolean;
  allDiffsReviewed: boolean;
  mrCount: number;
  baseOk: boolean;
  synced: boolean;
  model: 'old' | 'new';
  gateAllowed: boolean;
  /** Repo separado pronto para aprovar+QA (sem merge do CR). */
  approveOnly?: boolean;
}

export interface FlushAdvanceResult {
  action: FlushAdvanceAction;
  reason: FlushAdvanceReason;
}

/**
 * Decisão pura do Flush antes de mutações.
 * Checklist (prova + diff em todas as MRs) vale para os dois modelos.
 */
export function canFlushAdvanceTask(input: FlushAdvanceInput): FlushAdvanceResult {
  if (input.mrCount <= 0) {
    return { action: 'skip', reason: 'no_mrs' };
  }
  if (!input.proofAttested || !input.allDiffsReviewed) {
    return { action: 'skip', reason: 'checklist_incomplete' };
  }
  if (input.model === 'new' && (!input.baseOk || !input.synced)) {
    return { action: 'auto_return', reason: 'base_or_sync' };
  }
  if (input.model === 'new' && !input.gateAllowed && !input.approveOnly) {
    return { action: 'skip', reason: 'gate_blocked' };
  }
  return { action: 'advance', reason: null };
}
