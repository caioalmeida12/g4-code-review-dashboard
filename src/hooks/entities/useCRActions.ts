import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CrActionMetadata } from "../../types/crAction";
import { logCrAction } from "../../utils/logCrAction";
import { projectNameFromPath } from "../../utils/monorepoAppStats";
import { shouldAdvanceToQaAfterMerge } from "../../utils/mrUtils";

export interface ApproveMRParams extends CrActionMetadata {
  mrIid: number;
  projectPath?: string;
  taskId?: string;
  taskCustomId?: string;
  taskName?: string;
}

export interface TagTaskParams {
  taskId: string;
  tag: string;
}

export interface UpdateTaskStatusParams {
  taskId: string;
  status: string;
}

function withProjectMeta(
  projectPath: string | undefined,
  meta: CrActionMetadata | undefined,
): CrActionMetadata {
  if (!projectPath) return meta || {};
  return {
    projectPath,
    projectName: projectNameFromPath(projectPath),
    ...meta,
  };
}

export function useApproveMR() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      mrIid,
      projectPath,
      taskId,
      taskCustomId,
      taskName,
      ...meta
    }: ApproveMRParams) => {
      const url = projectPath
        ? `/api/gitlab/mrs/${mrIid}/approve?projectPath=${encodeURIComponent(projectPath)}`
        : `/api/gitlab/mrs/${mrIid}/approve`;
      const res = await fetch(url, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Falha ao aprovar MR no GitLab");
      const data = await res.json();
      await logCrAction({
        action: "approve_mr",
        ...withProjectMeta(projectPath, meta),
        mrIid,
        taskId,
        taskCustomId,
        taskName,
        detail: meta.detail || projectPath,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mrs"] });
      queryClient.invalidateQueries({ queryKey: ["cr-actions"] });
    },
  });
}

export interface MergeMRParams extends CrActionMetadata {
  mrIid: number;
  projectPath?: string;
  squash?: boolean;
  taskTitle?: string;
  taskTags?: Array<string | { name?: string }>;
  taskId?: string;
  taskCustomId?: string;
  taskName?: string;
  proofAttested?: boolean;
}

export function useMergeMR() {
  const queryClient = useQueryClient();
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();

  return useMutation({
    mutationFn: async ({
      mrIid,
      projectPath,
      squash,
      taskTitle,
      taskTags,
      taskId,
      taskCustomId,
      taskName,
      proofAttested,
      ...meta
    }: MergeMRParams) => {
      const res = await fetch(`/api/gitlab/mrs/${mrIid}/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectPath,
          squash,
          taskTitle,
          taskTags,
          taskId,
          proofAttested: proofAttested === true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Falha ao mergear MR no GitLab");
      }
      if (taskId) {
        await tagTaskMutation.mutateAsync({ taskId, tag: "cr-ok" });
        if (shouldAdvanceToQaAfterMerge(projectPath)) {
          await updateStatusMutation
            .mutateAsync({ taskId, status: "qa" })
            .catch((err) => {
              console.warn(
                "[CR-WEB] Merge ok, mas falhou ao avançar Homolog QA:",
                err?.message || err,
              );
            });
        }
      }
      await logCrAction({
        action: "merge_mr",
        ...withProjectMeta(projectPath, meta),
        mrIid,
        taskId,
        taskCustomId,
        taskName: taskName || taskTitle,
        squash: squash !== false,
        tagsApplied: taskId ? ["cr-ok"] : meta.tagsApplied,
        detail: meta.detail || (squash === false ? "sem squash" : "squash"),
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mrs"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["cr-actions"] });
    },
  });
}

export interface ReturnWithReasonParams extends CrActionMetadata {
  taskId: string;
  taskCustomId?: string;
  taskName?: string;
  reasonId: import("../../utils/mergePolicy").ReturnReasonId;
  otherText?: string;
  /** MRs com target fora da política — entra no comentário de base errada. */
  wrongBases?: import("../../utils/baseClassification").WrongBaseBranch[];
}

export function useReturnWithReason() {
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();
  const postCommentMutation = usePostClickUpComment();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      taskId,
      taskCustomId,
      taskName,
      reasonId,
      otherText,
      wrongBases,
      ...meta
    }: ReturnWithReasonParams) => {
      const { buildReturnComment } = await import("../../utils/mergePolicy");
      const commentText = buildReturnComment(reasonId, otherText, wrongBases);
      await tagTaskMutation.mutateAsync({ taskId, tag: "cr-corrigir" });
      await updateStatusMutation.mutateAsync({ taskId, status: "em correção" });
      await postCommentMutation.mutateAsync({ taskId, commentText });
      await logCrAction({
        action: "devolver",
        ...meta,
        taskId,
        taskCustomId,
        taskName,
        reasonId,
        tagsApplied: ["cr-corrigir"],
        detail: reasonId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["cr-actions"] });
    },
  });
}

export function useTagTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ taskId, tag }: TagTaskParams) => {
      const res = await fetch(
        `/api/clickup/tasks/${taskId}/tags/${encodeURIComponent(tag)}`,
        {
          method: "POST",
        },
      );
      if (!res.ok) throw new Error("Falha ao adicionar tag na tarefa ClickUp");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useUpdateTaskStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ taskId, status }: UpdateTaskStatusParams) => {
      const res = await fetch(`/api/clickup/tasks/${taskId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok)
        throw new Error("Falha ao atualizar status da tarefa ClickUp");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useInvalidateTaskCache() {
  return useMutation({
    mutationFn: async ({ taskId }: { taskId: string }) => {
      const res = await fetch(`/api/clickup/tasks/${taskId}/invalidate-cache`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Falha ao invalidar cache da tarefa");
      return res.json();
    },
  });
}

export function usePostClickUpComment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      taskId,
      commentText,
    }: {
      taskId: string;
      commentText: string;
    }) => {
      const res = await fetch(`/api/clickup/tasks/${taskId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentText }),
      });
      if (!res.ok) throw new Error("Falha ao enviar comentário para o ClickUp");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useReturnToCorrectionForPipeline() {
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();
  const postCommentMutation = usePostClickUpComment();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      taskId,
      taskCustomId,
      taskName,
      comment,
      tag,
      ...meta
    }: CrActionMetadata & {
      taskId: string;
      taskCustomId?: string;
      taskName?: string;
      comment?: string;
      tag?: string;
    }) => {
      const commentText = comment || "Corrigir pipeline";
      const appliedTag = tag || "cr-corrigir";
      await tagTaskMutation.mutateAsync({
        taskId,
        tag: appliedTag,
      });
      await updateStatusMutation.mutateAsync({ taskId, status: "em correção" });
      await postCommentMutation.mutateAsync({ taskId, commentText });
      await logCrAction({
        action: "return_pipeline",
        ...meta,
        taskId,
        taskCustomId,
        taskName,
        tagsApplied: [appliedTag],
        detail: commentText,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["cr-actions"] });
    },
  });
}

export interface ConflictingMRInfo {
  mrIid: number;
  mrTitle?: string;
  projectName?: string;
  targetBranch?: string;
}

export function useReturnToCorrectionForConflict() {
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();
  const postCommentMutation = usePostClickUpComment();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      taskId,
      taskCustomId,
      taskName,
      conflictingMRs,
      mrIid,
      mrTitle,
      projectName,
      targetBranch,
      comment,
      ...meta
    }: CrActionMetadata & {
      taskId: string;
      taskCustomId?: string;
      taskName?: string;
      conflictingMRs?: ConflictingMRInfo[];
      mrIid?: number;
      mrTitle?: string;
      projectName?: string;
      targetBranch?: string;
      comment?: string;
    }) => {
      await tagTaskMutation.mutateAsync({
        taskId,
        tag: "cr-front-end-corrigir",
      });
      await updateStatusMutation.mutateAsync({ taskId, status: "em correção" });

      const items: ConflictingMRInfo[] =
        conflictingMRs && conflictingMRs.length > 0
          ? conflictingMRs
          : mrIid
          ? [{ mrIid, mrTitle, projectName, targetBranch }]
          : [];

      if (items.length > 0) {
        for (const item of items) {
          const mrDetailsText = `MR !${item.mrIid}${item.mrTitle ? ` (${item.mrTitle})` : ""}`;
          const projectText = item.projectName ? ` no repositório ${item.projectName}` : "";
          const targetBranchText = item.targetBranch
            ? ` com a branch de destino (${item.targetBranch})`
            : "";
          const extraComment = comment ? `\n\nObservação adicional: ${comment}` : "";

          const commentText = `O Merge Request ${mrDetailsText}${projectText} possui conflitos de merge${targetBranchText}. Favor resolver os conflitos para dar sequência ao Code Review.${extraComment}`;

          await postCommentMutation.mutateAsync({ taskId, commentText });
        }
      } else {
        const commentText =
          comment ||
          "A tarefa possui conflitos de merge nos Merge Requests. Favor resolver os conflitos para dar sequência ao Code Review.";
        await postCommentMutation.mutateAsync({ taskId, commentText });
      }
      await logCrAction({
        action: "return_conflict",
        ...meta,
        taskId,
        taskCustomId,
        taskName,
        mrIid,
        tagsApplied: ["cr-front-end-corrigir"],
        detail: items.map((i) => `!${i.mrIid}`).join(", ") || comment,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["mrs"] });
      queryClient.invalidateQueries({ queryKey: ["cr-actions"] });
    },
  });
}

export function useRetryMRPipeline() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      mrIid,
      projectPath,
      taskId,
      taskCustomId,
      taskName,
      ...meta
    }: CrActionMetadata & {
      mrIid: number;
      projectPath?: string;
      taskId?: string;
      taskCustomId?: string;
      taskName?: string;
    }) => {
      const query = projectPath ? `?projectPath=${encodeURIComponent(projectPath)}` : "";
      const res = await fetch(`/api/gitlab/mrs/${mrIid}/pipeline/retry${query}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Falha ao acionar/reiniciar pipeline no GitLab");
      const data = await res.json();
      await logCrAction({
        action: "pipeline_retry",
        ...withProjectMeta(projectPath, meta),
        mrIid,
        taskId,
        taskCustomId,
        taskName,
        detail: meta.detail || projectPath,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mrs"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["cr-actions"] });
    },
  });
}
