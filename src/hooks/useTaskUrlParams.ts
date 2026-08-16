import { useState, useEffect } from 'react';
import { useQueryState, parseAsString, parseAsStringEnum, parseAsBoolean } from 'nuqs';
import type { TaskStatus } from '../types/task';

const LOCAL_STORAGE_SHOW_BACKEND_KEY = 'cr_show_backend';

export const useTaskUrlParams = () => {
  const [status, setStatus] = useQueryState<TaskStatus>(
    'status',
    parseAsStringEnum<TaskStatus>(['code-review', 'qa', 'correcao', 'aprovado', 'all'])
      .withDefault('code-review')
  );

  const [search, setSearch] = useQueryState(
    'search',
    parseAsString.withDefault('')
  );

  const [taskId, setTaskId] = useQueryState(
    'taskId',
    parseAsString.withDefault('')
  );

  const [mrId, setMrId] = useQueryState(
    'mrId',
    parseAsString.withDefault('')
  );

  const [groupBy, setGroupBy] = useQueryState(
    'groupBy',
    parseAsBoolean.withDefault(false)
  );

  const [showBackendParam, setShowBackendParam] = useQueryState(
    'showBackend',
    parseAsBoolean
  );

  const [showBackend, setShowBackendState] = useState<boolean>(() => {
    if (showBackendParam !== null) return showBackendParam;
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_SHOW_BACKEND_KEY);
      return stored === 'true';
    } catch {
      return false;
    }
  });

  const setShowBackend = (value: boolean | ((prev: boolean) => boolean)) => {
    setShowBackendState((prev) => {
      const nextVal = typeof value === 'function' ? value(prev) : value;
      try {
        localStorage.setItem(LOCAL_STORAGE_SHOW_BACKEND_KEY, String(nextVal));
      } catch (_) {}
      setShowBackendParam(nextVal ? true : null);
      return nextVal;
    });
  };

  useEffect(() => {
    if (showBackendParam !== null && showBackendParam !== showBackend) {
      setShowBackendState(showBackendParam);
      try {
        localStorage.setItem(LOCAL_STORAGE_SHOW_BACKEND_KEY, String(showBackendParam));
      } catch (_) {}
    }
  }, [showBackendParam]);

  return {
    status,
    setStatus,
    search,
    setSearch,
    taskId,
    setTaskId,
    mrId,
    setMrId,
    groupBy,
    setGroupBy,
    showBackend,
    setShowBackend,
  };
};
