import { useQueryState, parseAsString, parseAsStringEnum, parseAsBoolean } from 'nuqs';
import type { TaskStatus } from '../types/task';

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
    parseAsBoolean.withDefault(true)
  );

  const [sortBySize, setSortBySize] = useQueryState(
    'sortBySize',
    parseAsBoolean.withDefault(true)
  );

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
    sortBySize,
    setSortBySize,
  };
};
