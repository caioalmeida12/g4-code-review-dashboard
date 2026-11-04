import { useQuery, keepPreviousData } from '@tanstack/react-query';
import type { ClickUpTask, TaskFilterParams } from '../../types/task';
import type { ClickUpCommentPreview } from '../../utils/clickupComments';

export const taskQueryKeys = {
  all: ['tasks'] as const,
  list: (filters: TaskFilterParams) => [...taskQueryKeys.all, 'list', filters] as const,
  detail: (id: string) => [...taskQueryKeys.all, 'detail', id] as const,
  comments: (id: string) => [...taskQueryKeys.all, 'comments', id] as const,
};

function getApiBaseUrl(): string {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null') {
    return window.location.origin;
  }
  return '';
}

async function fetchClickUpTasks(filters: TaskFilterParams): Promise<ClickUpTask[]> {
  const queryParams = new URLSearchParams();
  if (filters.status) queryParams.set('status', filters.status);
  if (filters.search) queryParams.set('search', filters.search);
  if (filters.showBackend) queryParams.set('includeBackend', 'true');

  const baseUrl = getApiBaseUrl();

  const response = await fetch(`${baseUrl}/api/clickup/tasks?${queryParams.toString()}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({} as { error?: string }));
    throw new Error(
      body?.error ||
        (response.status === 429
          ? 'ClickUp rate limit (429). Tente novamente em instantes.'
          : 'Falha ao buscar tarefas do ClickUp'),
    );
  }
  return response.json();
}

export const useTasks = (filters: TaskFilterParams = {}) => {
  const query = useQuery({
    queryKey: taskQueryKeys.list(filters),
    queryFn: () => fetchClickUpTasks(filters),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 5,
  });

  return {
    tasks: query.data ?? [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
};

async function fetchTaskComments(taskId: string): Promise<ClickUpCommentPreview[]> {
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/clickup/tasks/${taskId}/comments`);
  if (!response.ok) {
    throw new Error('Falha ao buscar comentários da task no ClickUp');
  }
  return response.json();
}

export const useTaskComments = (taskId: string | null | undefined, enabled = true) => {
  const query = useQuery({
    queryKey: taskQueryKeys.comments(taskId || ''),
    queryFn: () => fetchTaskComments(taskId as string),
    enabled: Boolean(taskId) && enabled,
    staleTime: 1000 * 30,
  });

  return {
    comments: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
};
