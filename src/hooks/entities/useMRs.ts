import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import type { GitLabMR, MRFileDiff, PipelineDetail } from '../../types/mr';

export interface MRComment {
  id: number | string;
  discussion_id?: string;
  filePath: string;
  oldPath?: string;
  newLine?: number | null;
  oldLine?: number | null;
  line?: number;
  note: string;
  author: string;
  created_at: string;
}

export const mrQueryKeys = {
  all: ['mrs'] as const,
  byTask: (taskId: string) => [...mrQueryKeys.all, 'task', taskId] as const,
  diffs: (mrIid: number, projectPath?: string) => [...mrQueryKeys.all, 'diffs', mrIid, projectPath] as const,
  comments: (mrIid: number, projectPath?: string) => [...mrQueryKeys.all, 'comments', mrIid, projectPath] as const,
  viewedFiles: (mrIid: number, projectPath?: string) => [...mrQueryKeys.all, 'viewedFiles', mrIid, projectPath] as const,
  pipeline: (mrIid: number, projectPath?: string) => [...mrQueryKeys.all, 'pipeline', mrIid, projectPath] as const,
};

async function fetchTaskMRs(taskId: string): Promise<GitLabMR[]> {
  if (!taskId) return [];

  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  const response = await fetch(`${baseUrl}/api/gitlab/tasks/${taskId}/mrs`);
  if (!response.ok) {
    throw new Error('Falha ao buscar Merge Requests do GitLab');
  }
  return response.json();
}

async function fetchMRDiffs(mrIid: number, projectPath?: string): Promise<MRFileDiff[]> {
  if (!mrIid) return [];

  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  let url = `${baseUrl}/api/gitlab/mrs/${mrIid}/diffs`;
  if (projectPath) {
    url += `?projectPath=${encodeURIComponent(projectPath)}`;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Falha ao buscar Diffs do MR');
  }
  return response.json();
}

async function fetchMRComments(mrIid: number, projectPath?: string): Promise<MRComment[]> {
  if (!mrIid) return [];

  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  let url = `${baseUrl}/api/gitlab/mrs/${mrIid}/comments`;
  if (projectPath) {
    url += `?projectPath=${encodeURIComponent(projectPath)}`;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Falha ao buscar comentários do MR');
  }
  return response.json();
}

async function postMRComment(params: {
  mrIid: number;
  filePath: string;
  oldPath?: string;
  newLine?: number | null;
  oldLine?: number | null;
  note: string;
  projectPath?: string;
}) {
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  const response = await fetch(`${baseUrl}/api/gitlab/mrs/${params.mrIid}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filePath: params.filePath,
      oldPath: params.oldPath,
      newLine: params.newLine,
      oldLine: params.oldLine,
      note: params.note,
      projectPath: params.projectPath,
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || 'Falha ao enviar comentário para o GitLab');
  }
  return response.json();
}

export const useTaskMRs = (taskId: string) => {
  const query = useQuery({
    queryKey: mrQueryKeys.byTask(taskId),
    queryFn: () => fetchTaskMRs(taskId),
    enabled: Boolean(taskId),
    placeholderData: keepPreviousData,
  });

  return {
    mrs: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

export const useMRDiffs = (mrIid: number, projectPath?: string) => {
  const query = useQuery({
    queryKey: mrQueryKeys.diffs(mrIid, projectPath),
    queryFn: () => fetchMRDiffs(mrIid, projectPath),
    enabled: Boolean(mrIid),
    placeholderData: keepPreviousData,
  });

  return {
    diffs: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

export const useMRComments = (mrIid: number, projectPath?: string) => {
  const query = useQuery({
    queryKey: mrQueryKeys.comments(mrIid, projectPath),
    queryFn: () => fetchMRComments(mrIid, projectPath),
    enabled: Boolean(mrIid),
    placeholderData: keepPreviousData,
  });

  return {
    comments: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

export const useAddMRComment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: postMRComment,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: mrQueryKeys.comments(variables.mrIid, variables.projectPath),
      });
    },
  });
};

async function fetchMRViewedFiles(mrIid: number, projectPath?: string): Promise<string[]> {
  if (!mrIid) return [];
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  let url = `${baseUrl}/api/gitlab/mrs/${mrIid}/viewed-files`;
  if (projectPath) {
    url += `?projectPath=${encodeURIComponent(projectPath)}`;
  }

  const response = await fetch(url);
  if (!response.ok) {
    return [];
  }
  const data = await response.json();
  return data.viewedFiles || [];
}

async function postMRToggleFileViewed(params: {
  mrIid: number;
  filePath: string;
  viewed: boolean;
  projectPath?: string;
}) {
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  const response = await fetch(`${baseUrl}/api/gitlab/mrs/${params.mrIid}/viewed-files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filePath: params.filePath,
      viewed: params.viewed,
      projectPath: params.projectPath,
    }),
  });

  if (!response.ok) {
    throw new Error('Falha ao atualizar status de visto do arquivo no GitLab');
  }
  return response.json();
}

export const useMRViewedFiles = (mrIid: number, projectPath?: string) => {
  const query = useQuery({
    queryKey: mrQueryKeys.viewedFiles(mrIid, projectPath),
    queryFn: () => fetchMRViewedFiles(mrIid, projectPath),
    enabled: Boolean(mrIid),
    placeholderData: keepPreviousData,
  });

  return {
    viewedFiles: query.data ?? [],
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
};

export const useToggleMRFileViewed = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: postMRToggleFileViewed,
    onMutate: async (newVar) => {
      const queryKey = mrQueryKeys.viewedFiles(newVar.mrIid, newVar.projectPath);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<string[]>(queryKey) || [];

      let updated = [...previous];
      if (newVar.viewed) {
        if (!updated.includes(newVar.filePath)) updated.push(newVar.filePath);
      } else {
        updated = updated.filter((f) => f !== newVar.filePath);
      }

      queryClient.setQueryData<string[]>(queryKey, updated);
      return { previous };
    },
    onError: (_err, newVar, context) => {
      if (context?.previous) {
        const queryKey = mrQueryKeys.viewedFiles(newVar.mrIid, newVar.projectPath);
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({
        queryKey: mrQueryKeys.viewedFiles(variables.mrIid, variables.projectPath),
      });
    },
  });
};

async function fetchMRPipeline(mrIid: number, projectPath?: string): Promise<PipelineDetail | null> {
  if (!mrIid) return null;
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  let url = `${baseUrl}/api/gitlab/mrs/${mrIid}/pipeline`;
  if (projectPath) {
    url += `?projectPath=${encodeURIComponent(projectPath)}`;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Falha ao carregar detalhes da Pipeline do MR');
  }
  return response.json();
}

export const useMRPipeline = (mrIid: number, projectPath?: string) => {
  const query = useQuery({
    queryKey: mrQueryKeys.pipeline(mrIid, projectPath),
    queryFn: () => fetchMRPipeline(mrIid, projectPath),
    enabled: Boolean(mrIid),
    placeholderData: keepPreviousData,
  });

  return {
    pipeline: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};



