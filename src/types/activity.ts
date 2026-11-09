export type ActivityStatus = 'started' | 'completed' | 'interrupted' | 'blocked';

export interface ActivityFile {
  path: string;
  action: 'created' | 'modified' | 'deleted' | 'read';
  reason?: string;
}

export interface ActivityEntry {
  timestamp: string;
  agent: string;
  description: string;
  tag: string;
  status: ActivityStatus;
  task_ref?: string;
  files: ActivityFile[];
  summary?: string;
}

export interface ActivityFilters {
  days?: number;
  tag?: string;
  status?: ActivityStatus | '';
  agent?: string;
  q?: string;
}

export interface ActivityStats {
  total: number;
  byStatus: Record<ActivityStatus, number>;
  byTag: Record<string, number>;
  byAgent: Record<string, number>;
  openTaskRefs: Array<{ task_ref: string; description: string; timestamp: string; tag: string; agent: string }>;
  todayTotal: number;
}

export interface ActivityResponse {
  entries: ActivityEntry[];
  stats: ActivityStats;
  meta: {
    days: number;
    logsDir: string;
    from: string;
    to: string;
  };
}
