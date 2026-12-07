export type TaskStatus = 'code-review' | 'qa' | 'correcao' | 'aprovado' | 'all';

export interface ClickUpTask {
  id: string;
  custom_id?: string | null;
  name: string;
  description?: string;
  status: {
    status: string;
    color: string;
    type: string;
  };
  date_created: string;
  date_updated: string;
  creator: {
    id: number;
    username: string;
    email: string;
    profilePicture?: string;
  };
  assignees: Array<{
    id: number;
    username: string;
    email: string;
    profilePicture?: string;
  }>;
  tags: Array<{
    name: string;
    tag_fg: string;
    tag_bg: string;
  }>;
  url: string;
  mr_urls?: string[];
  touches_frontend?: boolean;
  touches_backend?: boolean;
  is_mixed?: boolean;
  has_front_ok?: boolean;
  has_back_ok?: boolean;
  has_conflicts?: boolean;
  has_pipeline_failure?: boolean;
  /** Falha só em jobs que não bloqueiam (pnpm-audit, clickup-on-pipeline-fail). */
  has_pipeline_warning?: boolean;
  has_pipeline_running?: boolean;
  /** Soma de linhas modificadas (additions + deletions) das MRs abertas. */
  change_size?: number;
  /** Soma de arquivos alterados (mudanças) das MRs abertas. */
  files_changed?: number;
  /** Autores únicos das MRs abertas (GitLab). */
  mr_authors?: string[];
}

export interface TaskFilterParams {
  status?: TaskStatus;
  search?: string;
  page?: number;
  limit?: number;
}
