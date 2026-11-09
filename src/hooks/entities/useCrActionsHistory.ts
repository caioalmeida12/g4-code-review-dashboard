import { useQuery, keepPreviousData } from '@tanstack/react-query';
import type { CrActionFilters, CrActionResponse } from '../../types/crAction';

export const crActionsQueryKeys = {
  all: ['cr-actions'] as const,
  list: (filters: CrActionFilters) => [...crActionsQueryKeys.all, 'list', filters] as const,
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

async function fetchCrActions(filters: CrActionFilters): Promise<CrActionResponse> {
  const queryParams = new URLSearchParams();
  if (filters.days) queryParams.set('days', String(filters.days));
  if (filters.action) queryParams.set('action', filters.action);
  if (filters.q) queryParams.set('q', filters.q);

  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/cr-actions?${queryParams.toString()}`);
  if (!response.ok) {
    throw new Error('Falha ao buscar histórico de ações do CR Web');
  }
  return response.json();
}

export const useCrActionsHistory = (filters: CrActionFilters = {}) => {
  const query = useQuery({
    queryKey: crActionsQueryKeys.list(filters),
    queryFn: () => fetchCrActions(filters),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 15,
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
