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

export interface CrActionChangeSize {
  files: number;
  additions: number;
  deletions: number;
}

export interface CrActionAppTouch {
  app: string;
  files: number;
  additions: number;
  deletions: number;
}

/** Campos opcionais gravados no evento (best-effort; backward-compatible). */
export interface CrActionMetadata {
  taskId?: string;
  taskCustomId?: string;
  taskName?: string;
  clickupUrl?: string;
  mrIid?: number;
  mrUrl?: string;
  projectPath?: string;
  projectName?: string;
  sourceBranch?: string;
  targetBranch?: string;
  pipelineStatus?: string;
  reasonId?: string;
  tagsApplied?: string[];
  squash?: boolean;
  changeSize?: CrActionChangeSize;
  appsTouched?: CrActionAppTouch[];
  detail?: string;
  raw?: Record<string, unknown>;
}

export interface CrActionEntry extends CrActionMetadata {
  id: string;
  timestamp: string;
  action: CrActionType;
}

export interface CrActionInput extends CrActionMetadata {
  action: CrActionType;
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
