import type { ClickUpTask } from '../types/task';
import type { GitLabMR } from '../types/mr';
import { resolveEffectiveCrModel } from './crModel';
import { classifyBaseMismatch, isBaseOk } from './baseClassification';
import {
  canMergeNewModel,
  REPOS_SEPARADOS_APPROVE_ONLY_REASON,
  shouldSquash,
  type MergeGateResult,
} from './mergePolicy';
import { isFlexPlatformMr, isMrSyncedToTarget } from './mrUtils';
import { pipelineCountsAsSuccess } from './pipelineJobPolicy';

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

/** Merge readiness sempre prefere flex-platform quando a task é híbrida. */
export function pickMergePrimaryMr(
  mrs: GitLabMR[],
  preferredMrIid?: number | null,
): GitLabMR | null {
  const platform = mrs.find((m) => isFlexPlatformMr(m));
  if (platform) return platform;
  if (preferredMrIid != null) {
    return mrs.find((m) => m.iid === preferredMrIid) || mrs[0] || null;
  }
  return mrs[0] || null;
}

export function evaluateTaskMergeReadiness(
  task: Pick<ClickUpTask, 'name' | 'tags'>,
  mrs: GitLabMR[],
  preferredMrIid?: number | null,
  proofAttested?: boolean,
): TaskMergeReadiness {
  const primaryMr = pickMergePrimaryMr(mrs, preferredMrIid);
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

  const baseMismatch = classifyBaseMismatch(
    task.name,
    primaryMr.target_branch,
    primaryMr,
  );
  const baseOk = isBaseOk(task.name, primaryMr.target_branch, primaryMr);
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
  const pipelineStatus =
    (typeof primaryMr.pipeline === 'object' && primaryMr.pipeline?.status) || '';
  const pipelineJobs =
    typeof primaryMr.pipeline === 'object' ? primaryMr.pipeline?.jobs : undefined;
  const pipelineOk = pipelineCountsAsSuccess(pipelineStatus, pipelineJobs);

  const qualityGate = canMergeNewModel({
    model,
    discussionsResolved,
    pipelineOk,
    synced,
    baseOk,
    proofAttested,
  });
  const platform = isFlexPlatformMr(primaryMr);
  let gate: MergeGateResult = qualityGate;
  if (qualityGate.allowed && !platform) {
    gate = {
      allowed: false,
      reason: REPOS_SEPARADOS_APPROVE_ONLY_REASON,
      approveOnly: true,
    };
  }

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
