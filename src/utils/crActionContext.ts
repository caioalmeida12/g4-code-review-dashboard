import type { CrActionMetadata } from '../types/crAction';
import type { GitLabMR } from '../types/mr';
import { projectNameFromPath } from './monorepoAppStats';

export interface CrActionTaskLike {
  id?: string;
  custom_id?: string | null;
  name?: string;
  url?: string;
}

/** Monta metadata barata já disponível no cliente no momento da ação. */
export function buildCrActionContext(options: {
  task?: CrActionTaskLike | null;
  mr?: Partial<GitLabMR> | null;
  extras?: CrActionMetadata;
}): CrActionMetadata {
  const { task, mr, extras } = options;
  const projectPath = mr?.project_path || extras?.projectPath;
  const changeSize =
    extras?.changeSize ||
    (mr?.diff_stats
      ? {
          files: mr.diff_stats.files_changed || 0,
          additions: mr.diff_stats.additions || 0,
          deletions: mr.diff_stats.deletions || 0,
        }
      : undefined);

  return {
    ...(task?.id ? { taskId: task.id } : {}),
    ...(task?.custom_id ? { taskCustomId: task.custom_id } : {}),
    ...(task?.name ? { taskName: task.name } : {}),
    ...(task?.url ? { clickupUrl: task.url } : {}),
    ...(typeof mr?.iid === 'number' ? { mrIid: mr.iid } : {}),
    ...(mr?.web_url ? { mrUrl: mr.web_url } : {}),
    ...(projectPath ? { projectPath, projectName: projectNameFromPath(projectPath) } : {}),
    ...(mr?.source_branch ? { sourceBranch: mr.source_branch } : {}),
    ...(mr?.target_branch ? { targetBranch: mr.target_branch } : {}),
    ...(mr?.pipeline && 'status' in mr.pipeline && mr.pipeline.status
      ? { pipelineStatus: String(mr.pipeline.status) }
      : {}),
    ...(changeSize ? { changeSize } : {}),
    ...extras,
  };
}
