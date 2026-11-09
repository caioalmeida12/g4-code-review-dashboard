import { useQuery, keepPreviousData } from '@tanstack/react-query';
import type { ActivityFilters, ActivityResponse } from '../../types/activity';

export const activityQueryKeys = {
  all: ['activity'] as const,
  list: (filters: ActivityFilters) => [...activityQueryKeys.all, 'list', filters] as const,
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

async function fetchActivity(filters: ActivityFilters): Promise<ActivityResponse> {
  const queryParams = new URLSearchParams();
  if (filters.days) queryParams.set('days', String(filters.days));
  if (filters.tag) queryParams.set('tag', filters.tag);
  if (filters.status) queryParams.set('status', filters.status);
  if (filters.agent) queryParams.set('agent', filters.agent);
  if (filters.q) queryParams.set('q', filters.q);

  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/activity?${queryParams.toString()}`);
  if (!response.ok) {
    throw new Error('Falha ao buscar histórico de atividade do GCH');
  }
  return response.json();
}

export const useActivity = (filters: ActivityFilters = {}) => {
  const query = useQuery({
    queryKey: activityQueryKeys.list(filters),
    queryFn: () => fetchActivity(filters),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  });

  return {
    entries: query.data?.entries ?? [],
    stats: query.data?.stats,
    meta: query.data?.meta,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
};
