export type FlushChecklistStatus =
  | 'ready'
  | 'missing_proof'
  | 'missing_diff'
  | 'no_mrs'
  | 'loading';

export interface FlushChecklistStatusInput {
  proofAttested: boolean;
  /** null = MRs ainda não carregadas */
  mrIids: number[] | null;
  allDiffsReviewed: boolean;
}

export function classifyFlushChecklistStatus(
  input: FlushChecklistStatusInput,
): FlushChecklistStatus {
  if (input.mrIids === null) return 'loading';
  if (input.mrIids.length === 0) return 'no_mrs';
  if (!input.proofAttested) return 'missing_proof';
  if (!input.allDiffsReviewed) return 'missing_diff';
  return 'ready';
}

export interface FlushChecklistSummary {
  ready: number;
  missing_proof: number;
  missing_diff: number;
  no_mrs: number;
  loading: number;
  /** Tarefas que o lote vai ignorar por checklist (exceto loading). */
  blocked: number;
}

export function summarizeFlushChecklistPreflight(
  statuses: FlushChecklistStatus[],
): FlushChecklistSummary {
  const summary: FlushChecklistSummary = {
    ready: 0,
    missing_proof: 0,
    missing_diff: 0,
    no_mrs: 0,
    loading: 0,
    blocked: 0,
  };
  for (const status of statuses) {
    summary[status] += 1;
    if (status !== 'ready' && status !== 'loading') {
      summary.blocked += 1;
    }
  }
  return summary;
}

export const FLUSH_CHECKLIST_STATUS_LABEL: Record<FlushChecklistStatus, string> = {
  ready: 'Checklist ok',
  missing_proof: 'Falta prova',
  missing_diff: 'Falta diff',
  no_mrs: 'Sem MR',
  loading: 'Carregando MRs…',
};
