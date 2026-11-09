export type PipelineStatus =
  | 'running'
  | 'success'
  | 'failed'
  | 'canceled'
  | 'skipped'
  | 'manual'
  | 'pending'
  | 'created';

export interface PipelineJob {
  id: number;
  name: string;
  stage: string;
  status: PipelineStatus;
  web_url?: string;
  duration?: number;
  started_at?: string;
  finished_at?: string;
}

export interface PipelineDetail {
  id: number;
  status: PipelineStatus;
  web_url: string;
  ref?: string;
  sha?: string;
  duration?: number;
  created_at?: string;
  updated_at?: string;
  user?: {
    name: string;
    username: string;
    avatar_url?: string;
  };
  jobs: PipelineJob[];
}

export interface GitLabMR {
  id: number;
  iid: number;
  project_id?: number;
  project_path?: string;
  title: string;
  description: string;
  state: 'opened' | 'closed' | 'merged';
  web_url: string;
  source_branch: string;
  target_branch: string;
  has_conflicts?: boolean;
  merge_status?: string;
  detailed_merge_status?: string;
  diverged_commits_count?: number;
  synced?: boolean;
  unresolved_discussions_count?: number;
  discussions_resolved?: boolean;
  author: {
    name: string;
    username: string;
    avatar_url?: string;
  };
  pipeline?: PipelineDetail | {
    id: number;
    status: PipelineStatus;
    web_url: string;
    jobs?: PipelineJob[];
  };
  diff_stats?: {
    additions: number;
    deletions: number;
    files_changed: number;
  };
}

export interface MRFileDiff {
  old_path: string;
  new_path: string;
  new_file: boolean;
  renamed_file: boolean;
  deleted_file: boolean;
  diff: string;
}

export interface InlineComment {
  id: string;
  mr_iid: number;
  file_path: string;
  line: number;
  note: string;
  author: string;
  created_at: string;
}
