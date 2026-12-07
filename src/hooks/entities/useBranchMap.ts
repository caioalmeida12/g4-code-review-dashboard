import { useEffect, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BranchMapConfig, BranchMapRule } from '../../types/branchMap';
import {
  getBranchMapVersion,
  setActiveBranchMapRules,
  subscribeBranchMap,
} from '../../utils/baseClassification';

export const branchMapQueryKey = ['config', 'branch-map'] as const;

function getApiBaseUrl(): string {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null') {
    return window.location.origin;
  }
  return '';
}

async function readConfig(response: Response, fallback: string): Promise<BranchMapConfig> {
  if (!response.ok) throw new Error(fallback);
  return response.json();
}

async function fetchBranchMap(): Promise<BranchMapConfig> {
  const response = await fetch(`${getApiBaseUrl()}/api/config/branch-map`);
  return readConfig(response, 'Falha ao carregar o mapa de branches');
}

async function putBranchMap(body: {
  rules: BranchMapRule[];
  sourceNote?: string;
}): Promise<BranchMapConfig> {
  const response = await fetch(`${getApiBaseUrl()}/api/config/branch-map`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return readConfig(response, 'Falha ao salvar o mapa de branches');
}

async function deleteBranchMap(): Promise<BranchMapConfig> {
  const response = await fetch(`${getApiBaseUrl()}/api/config/branch-map`, { method: 'DELETE' });
  return readConfig(response, 'Falha ao restaurar o mapa de branches');
}

export function useBranchMap() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: branchMapQueryKey,
    queryFn: fetchBranchMap,
    staleTime: 1000 * 30,
  });

  useEffect(() => {
    if (query.data?.rules) setActiveBranchMapRules(query.data.rules);
  }, [query.data]);

  const apply = (config: BranchMapConfig) => {
    setActiveBranchMapRules(config.rules);
    queryClient.setQueryData(branchMapQueryKey, config);
  };

  const save = useMutation({
    mutationFn: putBranchMap,
    onSuccess: apply,
  });

  const reset = useMutation({
    mutationFn: deleteBranchMap,
    onSuccess: apply,
  });

  return {
    config: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    save,
    reset,
  };
}

/** Re-render quando o mapa ativo muda (salvar/restaurar). */
export function useBranchMapVersion(): number {
  return useSyncExternalStore(subscribeBranchMap, getBranchMapVersion, getBranchMapVersion);
}
