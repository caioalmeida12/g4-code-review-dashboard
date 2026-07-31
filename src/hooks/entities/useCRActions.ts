import { useMutation, useQueryClient } from "@tanstack/react-query";

export interface ApproveMRParams {
  mrIid: number;
}

export interface TagTaskParams {
  taskId: string;
  tag: string;
}

export interface UpdateTaskStatusParams {
  taskId: string;
  status: string;
}

export function useApproveMR() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ mrIid }: ApproveMRParams) => {
      const res = await fetch(`/api/gitlab/mrs/${mrIid}/approve`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Falha ao aprovar MR no GitLab");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mrs"] });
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
      comment,
    }: {
      taskId: string;
      comment?: string;
    }) => {
      const commentText = comment || "Corrigir pipeline front-end";
      await tagTaskMutation.mutateAsync({
        taskId,
        tag: "cr-front-end-corrigir",
      });
      await updateStatusMutation.mutateAsync({ taskId, status: "em correção" });
      await postCommentMutation.mutateAsync({ taskId, commentText });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useReturnToCorrectionForConflict() {
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();
  const postCommentMutation = usePostClickUpComment();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      taskId,
      mrIid,
      mrTitle,
      projectName,
      targetBranch,
      comment,
    }: {
      taskId: string;
      mrIid?: number;
      mrTitle?: string;
      projectName?: string;
      targetBranch?: string;
      comment?: string;
    }) => {
      const mrDetailsText = mrIid
        ? `MR !${mrIid}${mrTitle ? ` (${mrTitle})` : ""}`
        : "MR";
      const projectText = projectName ? ` no repositório ${projectName}` : "";
      const targetBranchText = targetBranch
        ? ` com a branch de destino (${targetBranch})`
        : "";
      const commentText =
        comment ||
        `O Merge Request ${mrDetailsText}${projectText} possui conflitos de merge${targetBranchText}. Favor resolver os conflitos para dar sequência ao Code Review.`;

      await tagTaskMutation.mutateAsync({
        taskId,
        tag: "cr-front-end-corrigir",
      });
      await updateStatusMutation.mutateAsync({ taskId, status: "em correção" });
      await postCommentMutation.mutateAsync({ taskId, commentText });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["mrs"] });
    },
  });
}
