export type CrActionType =
  | 'approve_mr'
  | 'merge_mr'
  | 'devolver'
  | 'return_pipeline'
  | 'return_conflict'
  | 'flush_advance'
  | 'flush_return'
  | 'pipeline_retry'
  | 'status_update'
  | 'tag'
  | 'comment';

export interface CrActionEntry {
  id: string;
  timestamp: string;
  action: CrActionType;
  taskId?: string;
  taskCustomId?: string;
  taskName?: string;
  mrIid?: number;
  detail?: string;
}

export interface CrActionInput {
  action: CrActionType;
  taskId?: string;
  taskCustomId?: string;
  taskName?: string;
  mrIid?: number;
  detail?: string;
  timestamp?: string;
}

export interface CrActionFilters {
  days?: number;
  action?: CrActionType | '';
  q?: string;
}

export interface CrActionTaskSummary {
  taskId: string;
  taskCustomId?: string;
  taskName?: string;
  actionCount: number;
  lastAction: CrActionType;
  lastTimestamp: string;
}

export interface CrActionStats {
  total: number;
  todayTotal: number;
  uniqueTasks: number;
  byAction: Partial<Record<CrActionType, number>>;
  tasksTouched: CrActionTaskSummary[];
}

export interface CrActionResponse {
  entries: CrActionEntry[];
  stats: CrActionStats;
  meta: {
    days: number;
    storePath: string;
    from: string;
    to: string;
  };
}
