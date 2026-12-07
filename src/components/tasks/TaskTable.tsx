import React, { useEffect } from 'react';
import type { ClickUpTask, TaskStatus } from '../../types/task';
import { matchesTaskStatus, useTasks } from '../../hooks/entities/useTasks';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { getTaskCategory, TASK_CATEGORIES } from '../../utils/taskCategories';
import {
  formatChangeSizeLabel,
  formatFilesChangedLabel,
  orderTasksForTable,
} from '../../utils/taskChangeSize';
import { normalizeSearchFromClickUpInput, parseClickUpTaskRefs } from '../../utils/parseClickUpTaskRefs';
import { BatchFeedbackModal } from './BatchFeedbackModal';
import {
  Search,
  AlertCircle,
  Loader2,
  Layers,
  GitMerge,
  XCircle,
  ArrowDownNarrowWide,
  User,
  X,
  MessageSquareShare,
  AlertTriangle,
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import { cn } from '../../lib/utils';
import { queueStatusDot, StatusPill, statusTone } from '../../utils/statusTone';

interface TaskTableProps {
  onSelectTask?: (taskId: string) => void;
}

function taskAuthorsLabel(task: ClickUpTask): string | null {
  if (task.mr_authors && task.mr_authors.length > 0) {
    return task.mr_authors.join(', ');
  }
  if (task.creator?.username) {
    return task.creator.username;
  }
  return null;
}

export const TaskTable: React.FC<TaskTableProps> = ({ onSelectTask }) => {
  const {
    status,
    setStatus,
    search,
    setSearch,
    taskId,
    setTaskId,
    setMrId,
    groupBy,
    setGroupBy,
    sortBySize,
    setSortBySize,
  } = useTaskUrlParams();
  const { tasks, allRefTasks, hasExplicitRefs, isLoading, isError } = useTasks({
    status,
    search,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setGroupBy(!groupBy);
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setSortBySize(!sortBySize);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [groupBy, setGroupBy, sortBySize, setSortBySize]);

  const [alertFilter, setAlertFilter] = React.useState<'all' | 'conflicts' | 'pipeline_failed'>(
    'all',
  );
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);

  const conflictCount = React.useMemo(() => tasks.filter((t) => t.has_conflicts).length, [tasks]);
  const failedPipelineCount = React.useMemo(
    () => tasks.filter((t) => t.has_pipeline_failure).length,
    [tasks],
  );

  const filteredTasksByAlert = React.useMemo(() => {
    if (alertFilter === 'conflicts') {
      return tasks.filter((t) => t.has_conflicts);
    }
    if (alertFilter === 'pipeline_failed') {
      return tasks.filter((t) => t.has_pipeline_failure);
    }
    return tasks;
  }, [tasks, alertFilter]);

  const sortedTasks = React.useMemo(
    () => orderTasksForTable(filteredTasksByAlert, { groupBy, sortBySize }),
    [filteredTasksByAlert, groupBy, sortBySize],
  );
  const feedbackTasks = hasExplicitRefs ? allRefTasks : sortedTasks;
  const feedbackRefOrder = hasExplicitRefs ? parseClickUpTaskRefs(search) : undefined;

  const statusOptions: { label: string; value: TaskStatus }[] = [
    { label: 'Code Review', value: 'code-review' },
    { label: 'QA', value: 'qa' },
    { label: 'Correção', value: 'correcao' },
    { label: 'Aprovados', value: 'aprovado' },
    { label: 'Todos', value: 'all' },
  ];

  const statusTabLabel = (opt: (typeof statusOptions)[number]) => {
    if (!hasExplicitRefs) return opt.label;
    const count = allRefTasks.filter((t) => matchesTaskStatus(t, opt.value)).length;
    return `${opt.label} (${count})`;
  };

  const handleRowClick = (selectedId: string) => {
    if (selectedId !== taskId) {
      setTaskId(selectedId);
      setMrId('');
    }
    onSelectTask?.(selectedId);
  };

  const applyClickUpSearch = (raw: string) => {
    const normalized = normalizeSearchFromClickUpInput(raw);
    void setSearch(normalized.searchValue);
    if (normalized.isClickUpPaste && normalized.refs.length > 0) {
      void setStatus('all');
      void setMrId('');
      void setTaskId(normalized.refs[0] || '');
    }
  };

  const handleSearchChange = (value: string) => {
    const normalized = normalizeSearchFromClickUpInput(value);
    if (normalized.isClickUpPaste) {
      applyClickUpSearch(value);
      return;
    }
    void setSearch(value);
  };

  const handleSearchPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text');
    const normalized = normalizeSearchFromClickUpInput(text);
    if (!normalized.isClickUpPaste) return;
    event.preventDefault();
    applyClickUpSearch(text);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-sidebar">
      <div className="p-3 border-b space-y-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              placeholder="Buscar ID, título ou link ClickUp..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              onPaste={handleSearchPaste}
              className={cn('pl-8 h-8 text-xs bg-background', search ? 'pr-8' : undefined)}
              data-testid="search-input"
            />
            {search ? (
              <button
                type="button"
                onClick={() => void setSearch('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                aria-label="Limpar busca"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <span
            className="text-[11px] text-muted-foreground tabular-nums shrink-0"
            data-testid="visible-task-count"
          >
            {sortedTasks.length} {sortedTasks.length === 1 ? 'tarefa' : 'tarefas'}
          </span>
        </div>

        <Tabs value={status} onValueChange={(v) => void setStatus(v as TaskStatus)}>
          <TabsList className="h-auto w-full justify-start gap-0.5 overflow-x-auto bg-transparent p-0 rounded-none">
            {statusOptions.map((opt) => (
              <TabsTrigger
                key={opt.value}
                value={opt.value}
                className="h-7 flex-none rounded-md px-2 text-[11px] font-medium text-muted-foreground shadow-none data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs dark:data-[state=active]:bg-background dark:data-[state=active]:text-foreground"
              >
                {opt.value !== 'all' ? (
                  <span className={cn('size-[7px] rounded-full shrink-0', queueStatusDot(opt.value))} />
                ) : null}
                {statusTabLabel(opt)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-1 overflow-x-auto">
          <Button
            type="button"
            variant={groupBy ? 'secondary' : 'ghost'}
            size="xs"
            onClick={() => setGroupBy(!groupBy)}
            data-testid="group-by-btn"
            title="Atalho [G] para agrupar tarefas por categoria/tipo"
          >
            <Layers className="w-3.5 h-3.5" />
            Agrupar {groupBy ? '(Ativo)' : '[G]'}
          </Button>

          <Button
            type="button"
            variant={sortBySize ? 'secondary' : 'ghost'}
            size="xs"
            onClick={() => setSortBySize(!sortBySize)}
            data-testid="sort-by-size-btn"
            title="Atalho [S] para ordenar pelas MRs com menos linhas modificadas primeiro"
          >
            <ArrowDownNarrowWide className="w-3.5 h-3.5" />
            Menores {sortBySize ? '(Ativo)' : '[S]'}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setFeedbackOpen(true)}
            disabled={feedbackTasks.length === 0}
            data-testid="batch-feedback-btn"
            title="Gerar feedback do lote para colar no chat"
          >
            <MessageSquareShare className="w-3.5 h-3.5" />
            Feedback
          </Button>

          {conflictCount > 0 && (
            <Button
              type="button"
              variant={alertFilter === 'conflicts' ? 'destructive' : 'outline'}
              size="xs"
              onClick={() =>
                setAlertFilter(alertFilter === 'conflicts' ? 'all' : 'conflicts')
              }
              data-testid="filter-conflicts-btn"
            >
              <GitMerge className="w-3.5 h-3.5" />
              Conflitos ({conflictCount})
            </Button>
          )}

          {failedPipelineCount > 0 && (
            <Button
              type="button"
              variant={alertFilter === 'pipeline_failed' ? 'destructive' : 'outline'}
              size="xs"
              onClick={() =>
                setAlertFilter(alertFilter === 'pipeline_failed' ? 'all' : 'pipeline_failed')
              }
              data-testid="filter-pipelines-btn"
            >
              <XCircle className="w-3.5 h-3.5" />
              Pipelines Falhando ({failedPipelineCount})
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
        {isLoading ? (
          <div className="p-4 space-y-3" data-testid="task-table-loading">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : isError ? (
          <div className="p-8 text-center text-destructive flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>Erro ao carregar tarefas do ClickUp</span>
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-xs">
            Nenhuma tarefa encontrada com os filtros selecionados.
          </div>
        ) : (
          <div data-testid="task-table" className="px-2 py-2 space-y-1">
            {sortedTasks.map((task, index) => {
              const currentCat = getTaskCategory(task);
              const prevTask = index > 0 ? sortedTasks[index - 1] : null;
              const prevCat = prevTask ? getTaskCategory(prevTask) : null;
              const showCategoryHeader = groupBy && currentCat !== prevCat;
              const catInfo = TASK_CATEGORIES[currentCat];
              const isSelected = task.id === taskId;
              const tone = statusTone(task.status?.status);
              const filesLabel = formatFilesChangedLabel(task.files_changed);
              const sizeLabel = formatChangeSizeLabel(task.change_size);
              const authors = taskAuthorsLabel(task);

              return (
                <React.Fragment key={task.id}>
                  {showCategoryHeader && (
                    <div className="px-2 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      {catInfo.badge}
                    </div>
                  )}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleRowClick(task.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleRowClick(task.id);
                      }
                    }}
                    className={cn(
                      'rounded-md px-3 py-2.5 cursor-pointer transition-colors duration-100 ease cr-hover-row relative outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'bg-background shadow-xs ring-1 ring-border text-foreground'
                        : 'text-foreground/90 hover:bg-accent/60',
                    )}
                    data-testid={`task-row-${task.id}`}
                    data-selected={isSelected ? 'true' : 'false'}
                  >
                    {isSelected ? (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-foreground"
                        aria-hidden
                      />
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span className={cn('size-[7px] rounded-full shrink-0', tone.dotClass)} />
                        <span className="font-mono text-[11px] text-muted-foreground truncate">
                          {task.custom_id || task.id}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2 shrink-0 tabular-nums text-[11px]">
                        <StatusPill tone={tone.textClass} label={tone.label} solid={tone.solid} />
                        {(filesLabel || sizeLabel) && (
                          <span className="text-muted-foreground">
                            {filesLabel ? (
                              <span data-testid={`files-changed-badge-${task.id}`}>{filesLabel}</span>
                            ) : null}
                            {filesLabel && sizeLabel ? <span> · </span> : null}
                            {sizeLabel ? (
                              <span data-testid={`change-size-badge-${task.id}`}>{sizeLabel}</span>
                            ) : null}
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="text-[13px] font-medium leading-snug text-foreground line-clamp-2 mt-1">
                      {task.name}
                    </p>
                    <div className="mt-1.5 flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                      {authors && (
                        <span
                          className="inline-flex items-center gap-1 truncate max-w-full"
                          data-testid={`task-authors-${task.id}`}
                          title={
                            task.mr_authors?.length
                              ? 'Autor(es) das MRs'
                              : `Solicitante: ${authors}`
                          }
                        >
                          <User className="size-3 shrink-0" />
                          {authors}
                        </span>
                      )}
                      {task.mr_urls && task.mr_urls.length > 0 && (
                        <span className="tabular-nums">{task.mr_urls.length} MR(s)</span>
                      )}
                      {task.has_conflicts && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-medium text-destructive-foreground"
                          data-testid={`conflict-badge-${task.id}`}
                        >
                          <GitMerge className="size-3" />
                          Conflito
                        </span>
                      )}
                      {task.has_pipeline_warning && !task.has_pipeline_failure && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                          data-testid={`pipeline-warning-badge-${task.id}`}
                          title="pnpm-audit ou clickup-on-pipeline-fail — não devolve a tarefa"
                        >
                          <AlertTriangle className="size-3" />
                          Aviso
                        </span>
                      )}
                      {task.has_pipeline_failure && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-medium text-destructive-foreground"
                          data-testid={`pipeline-failed-badge-${task.id}`}
                        >
                          <XCircle className="size-3" />
                          Pipeline Falhou
                        </span>
                      )}
                      {task.has_pipeline_running && !task.has_pipeline_failure && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-status-progress px-1.5 py-0.5 text-[10px] font-medium text-white"
                          data-testid={`pipeline-running-badge-${task.id}`}
                        >
                          <Loader2 className="size-3 animate-spin" />
                          Pipeline Rodando
                        </span>
                      )}
                    </div>
                    {(task.tags || []).length > 0 && (
                      <p className="mt-1 text-[10px] text-muted-foreground/75 font-mono truncate">
                        {(task.tags || []).map((tag) => tag.name).join(' · ')}
                      </p>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
      <BatchFeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        tasks={feedbackTasks}
        refOrder={feedbackRefOrder}
      />
    </div>
  );
};