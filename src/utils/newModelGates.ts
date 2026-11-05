import type { ClickUpTask } from '../types/task';
import type { GitLabMR } from '../types/mr';
import { resolveEffectiveCrModel } from './crModel';
import { classifyBaseMismatch, isBaseOk } from './baseClassification';
import { canMergeNewModel, shouldSquash, type MergeGateResult } from './mergePolicy';
import { isMrSyncedToTarget } from './mrUtils';

export interface TaskMergeReadiness {
  model: 'new' | 'old';
  primaryMr: GitLabMR | null;
  baseOk: boolean;
  baseMismatch: ReturnType<typeof classifyBaseMismatch>;
  synced: boolean;
  discussionsResolved: boolean;
  pipelineOk: boolean;
  gate: MergeGateResult;
  squash: boolean;
}

export function evaluateTaskMergeReadiness(
  task: Pick<ClickUpTask, 'name' | 'tags'>,
  mrs: GitLabMR[],
  preferredMrIid?: number | null,
  proofAttested?: boolean,
): TaskMergeReadiness {
  const primaryMr =
    (preferredMrIid
      ? mrs.find((m) => m.iid === preferredMrIid)
      : undefined) ||
    mrs[0] ||
    null;
  const model = resolveEffectiveCrModel(task.tags, mrs);

  if (!primaryMr) {
    return {
      model,
      primaryMr: null,
      baseOk: false,
      baseMismatch: null,
      synced: false,
      discussionsResolved: false,
      pipelineOk: false,
      gate: { allowed: false, reason: 'Nenhum MR encontrado' },
      squash: true,
    };
  }

  const baseMismatch = classifyBaseMismatch(task.name, primaryMr.target_branch);
  const baseOk = isBaseOk(task.name, primaryMr.target_branch);
  const synced =
    primaryMr.synced !== undefined
      ? Boolean(primaryMr.synced)
      : isMrSyncedToTarget({
          has_conflicts: primaryMr.has_conflicts,
          merge_status: primaryMr.merge_status,
          detailed_merge_status: primaryMr.detailed_merge_status,
          diverged_commits_count: primaryMr.diverged_commits_count,
        });
  const discussionsResolved =
    primaryMr.discussions_resolved !== undefined
      ? Boolean(primaryMr.discussions_resolved)
      : (primaryMr.unresolved_discussions_count || 0) === 0;
  const pipelineStatus = (
    (typeof primaryMr.pipeline === 'object' && primaryMr.pipeline?.status) ||
    ''
  ).toLowerCase();
  const pipelineOk = pipelineStatus === 'success';

  const gate = canMergeNewModel({
    model,
    discussionsResolved,
    pipelineOk,
    synced,
    baseOk,
    proofAttested,
  });

  return {
    model,
    primaryMr,
    baseOk,
    baseMismatch,
    synced,
    discussionsResolved,
    pipelineOk,
    gate,
    squash: shouldSquash(primaryMr.source_branch, primaryMr.target_branch),
  };
}
