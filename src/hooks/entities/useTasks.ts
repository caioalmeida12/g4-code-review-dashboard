import { useQuery, keepPreviousData } from '@tanstack/react-query';
import type { ClickUpTask, TaskFilterParams } from '../../types/task';

export const taskQueryKeys = {
  all: ['tasks'] as const,
  list: (filters: TaskFilterParams) => [...taskQueryKeys.all, 'list', filters] as const,
  detail: (id: string) => [...taskQueryKeys.all, 'detail', id] as const,
};

async function fetchClickUpTasks(filters: TaskFilterParams): Promise<ClickUpTask[]> {
  const queryParams = new URLSearchParams();
  if (filters.status) queryParams.set('status', filters.status);
  if (filters.search) queryParams.set('search', filters.search);
  if (filters.showBackend) queryParams.set('includeBackend', 'true');

  const baseUrl =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';

  const response = await fetch(`${baseUrl}/api/clickup/tasks?${queryParams.toString()}`);
  if (!response.ok) {
    throw new Error('Falha ao buscar tarefas do ClickUp');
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
