import { useMemo } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import type { ClickUpTask, TaskFilterParams, TaskStatus } from '../../types/task';
import type { ClickUpCommentPreview } from '../../utils/clickupComments';
import { parseClickUpTaskRefs } from '../../utils/parseClickUpTaskRefs';

export type TaskServerFilters = Omit<TaskFilterParams, 'search'>;

export const taskQueryKeys = {
  all: ['tasks'] as const,
  list: (filters: TaskServerFilters) => [...taskQueryKeys.all, 'list', filters] as const,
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

function taskMatchesRef(task: ClickUpTask, ref: string): boolean {
  const needle = ref.toLowerCase();
  return task.id?.toLowerCase() === needle || task.custom_id?.toLowerCase() === needle;
}

export function filterTasksBySearch(tasks: ClickUpTask[], search?: string): ClickUpTask[] {
  if (!search?.trim()) return tasks;

  const refs = parseClickUpTaskRefs(search);
  if (refs.length > 0) {
    return tasks.filter((task) => refs.some((ref) => taskMatchesRef(task, ref)));
  }

  const q = search.toLowerCase().trim();
  return tasks.filter(
    (task) =>
      task.name?.toLowerCase().includes(q) ||
      task.custom_id?.toLowerCase().includes(q) ||
      task.id?.toLowerCase().includes(q) ||
      task.tags?.some((tag) => tag.name?.toLowerCase().includes(q)),
  );
}

const TASK_STATUS_ALIASES: Record<Exclude<TaskStatus, 'all'>, string[]> = {
  'code-review': ['code review', 'code-review'],
  qa: ['qa', 'em homologação qa', 'em homologacao qa', 'homologação qa', 'homologacao qa'],
  correcao: [
    'correção',
    'correcao',
    'em correção',
    'em correcao',
    'pendência/correção',
    'pendencia/correcao',
  ],
  aprovado: ['aprovado', 'aprovados', 'concluido', 'concluído', 'finalizadas', 'finalizada'],
};

export function matchesTaskStatus(task: ClickUpTask, status?: TaskStatus): boolean {
  if (!status || status === 'all') return true;
  const normalized = (task.status?.status || '').toLowerCase().trim();
  const aliases = TASK_STATUS_ALIASES[status];
  return aliases.some((alias) => normalized === alias.toLowerCase());
}

export function mergeTasksById(listTasks: ClickUpTask[], explicitTasks: ClickUpTask[]): ClickUpTask[] {
  const seen = new Set<string>();
  const merged: ClickUpTask[] = [];
  for (const task of [...explicitTasks, ...listTasks]) {
    if (!task?.id || seen.has(task.id)) continue;
    seen.add(task.id);
    merged.push(task);
  }
  return merged;
}

async function fetchClickUpTasks(filters: TaskServerFilters): Promise<ClickUpTask[]> {
  const queryParams = new URLSearchParams();
  if (filters.status) queryParams.set('status', filters.status);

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

async function fetchTasksByIds(ids: string[]): Promise<ClickUpTask[]> {
  if (ids.length === 0) return [];
  const queryParams = new URLSearchParams();
  queryParams.set('ids', ids.join(','));
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/clickup/tasks/by-ids?${queryParams.toString()}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({} as { error?: string }));
    throw new Error(body?.error || 'Falha ao buscar tarefas por id no ClickUp');
  }
  return response.json();
}

export const useTasks = (filters: TaskFilterParams = {}) => {
  const { search, ...serverFilters } = filters;
  const refs = useMemo(() => parseClickUpTaskRefs(search || '').slice(0, 30), [search]);
  const query = useQuery({
    queryKey: taskQueryKeys.list(serverFilters),
    queryFn: () => fetchClickUpTasks(serverFilters),
    enabled: refs.length === 0,
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 5,
  });
  const byIdQuery = useQuery({
    queryKey: [...taskQueryKeys.all, 'by-ids', [...refs].sort()],
    queryFn: () => fetchTasksByIds(refs),
    enabled: refs.length > 0,
    staleTime: 1000 * 60 * 5,
  });

  const hasExplicitRefs = refs.length > 0;

  const allRefTasks = useMemo((): ClickUpTask[] => {
    if (!hasExplicitRefs) return [];
    return filterTasksBySearch(byIdQuery.data ?? [], search);
  }, [byIdQuery.data, hasExplicitRefs, search]);

  const tasks = useMemo(() => {
    if (hasExplicitRefs) {
      return allRefTasks.filter((t) => matchesTaskStatus(t, serverFilters.status));
    }
    return filterTasksBySearch(mergeTasksById(query.data ?? [], []), search);
  }, [allRefTasks, hasExplicitRefs, query.data, search, serverFilters.status]);

  return {
    tasks,
    allRefTasks,
    hasExplicitRefs,
    isLoading: tasks.length === 0 && (query.isFetching || byIdQuery.isFetching),
    isFetching: query.isFetching || byIdQuery.isFetching,
    isError: tasks.length === 0 && (query.isError || byIdQuery.isError),
    error: byIdQuery.error || query.error,
    refetch: () => {
      void byIdQuery.refetch();
      return query.refetch();
    },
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
