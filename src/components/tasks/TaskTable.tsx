import React, { useEffect } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  createColumnHelper,
} from '@tanstack/react-table';
import type { ClickUpTask, TaskStatus } from '../../types/task';
import { useTasks } from '../../hooks/entities/useTasks';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { getTaskCategory, TASK_CATEGORIES } from '../../utils/taskCategories';
import {
  formatChangeSizeLabel,
  formatFilesChangedLabel,
  orderTasksForTable,
} from '../../utils/taskChangeSize';
import { normalizeSearchFromClickUpInput } from '../../utils/parseClickUpTaskRefs';
import { Search, AlertCircle, Loader2, Layers, GitMerge, XCircle, ArrowDownNarrowWide } from 'lucide-react';

const columnHelper = createColumnHelper<ClickUpTask>();

interface TaskTableProps {
  onSelectTask?: (taskId: string) => void;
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
  const { tasks, isLoading, isFetching, isError } = useTasks({ status, search });

  // Keybinding [G] agrupar; [S] ordenar por tamanho (menores primeiro)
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

  const [alertFilter, setAlertFilter] = React.useState<'all' | 'conflicts' | 'pipeline_failed'>('all');

  const conflictCount = React.useMemo(() => tasks.filter((t) => t.has_conflicts).length, [tasks]);
  const failedPipelineCount = React.useMemo(
    () => tasks.filter((t) => t.has_pipeline_failure).length,
    [tasks]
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

  const columns = React.useMemo(
    () => [
      columnHelper.accessor('custom_id', {
        header: 'ID',
        cell: (info) => (
          <span className="font-mono text-xs font-semibold text-slate-400 block truncate">
            {info.getValue() || info.row.original.id}
          </span>
        ),
      }),
      columnHelper.accessor('name', {
        header: 'Tarefa',
        cell: (info) => {
          const task = info.row.original;
          const rawStatus = task.status?.status || 'Code Review';
          const val = rawStatus.toLowerCase();
          let colorClass = 'bg-amber-950/80 text-amber-300 border-amber-500/40';
          if (val === 'qa') colorClass = 'bg-purple-950/80 text-purple-300 border-purple-500/40';
          if (val === 'em correção' || val === 'correção')
            colorClass = 'bg-rose-950/80 text-rose-300 border-rose-500/40';
          if (val === 'aprovado' || val === 'concluido')
            colorClass = 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40';

          const tags = task.tags || [];
          const changeSizeLabel = formatChangeSizeLabel(task.change_size);
          const filesChangedLabel = formatFilesChangedLabel(task.files_changed);

          return (
            <div className="flex flex-col gap-1.5 py-0.5 min-w-0 pr-1">
              {/* Title */}
              <span className="font-medium text-slate-100 leading-snug break-words">
                {info.getValue()}
              </span>

              {/* Metadata Badges Row */}
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                {/* Status Badge */}
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${colorClass} whitespace-nowrap shadow-sm`}
                >
                  {rawStatus}
                </span>

                {/* MR Count */}
                {task.mr_urls && task.mr_urls.length > 0 && (
                  <span className="text-[11px] text-blue-400 font-medium whitespace-nowrap">
                    {task.mr_urls.length} MR(s)
                  </span>
                )}

                {/* Mudanças = arquivos alterados nas MRs abertas */}
                {filesChangedLabel && (
                  <span
                    className="text-[11px] text-slate-400 font-mono whitespace-nowrap"
                    title="Arquivos alterados (mudanças) somados nas MRs abertas"
                    data-testid={`files-changed-badge-${task.id}`}
                  >
                    {filesChangedLabel}
                  </span>
                )}

                {/* Tamanho das mudanças (linhas +/- nas MRs abertas) */}
                {changeSizeLabel && (
                  <span
                    className="text-[11px] text-slate-400 font-mono whitespace-nowrap"
                    title="Linhas modificadas (additions + deletions) somadas nas MRs abertas"
                    data-testid={`change-size-badge-${task.id}`}
                  >
                    {changeSizeLabel}
                  </span>
                )}

                {/* Sneak Peak: Conflito de Merge */}
                {task.has_conflicts && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-rose-950/90 text-rose-300 border border-rose-500/60 shadow-sm whitespace-nowrap"
                    title="Merge Request com conflitos de merge"
                    data-testid={`conflict-badge-${task.id}`}
                  >
                    <GitMerge className="w-3 h-3 text-rose-400 shrink-0" />
                    <span>Conflito</span>
                  </span>
                )}

                {/* Sneak Peak: Pipeline Falhou */}
                {task.has_pipeline_failure && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-rose-950/90 text-rose-300 border border-rose-500/60 shadow-sm whitespace-nowrap"
                    title="Pipeline CI/CD com erro / falha"
                    data-testid={`pipeline-failed-badge-${task.id}`}
                  >
                    <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
                    <span>Pipeline Falhou</span>
                  </span>
                )}

                {/* Sneak Peak: Pipeline Rodando */}
                {task.has_pipeline_running && !task.has_pipeline_failure && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-blue-950/90 text-blue-300 border border-blue-500/60 shadow-sm animate-pulse whitespace-nowrap"
                    title="Pipeline CI/CD em execução"
                    data-testid={`pipeline-running-badge-${task.id}`}
                  >
                    <Loader2 className="w-3 h-3 text-blue-400 shrink-0 animate-spin" />
                    <span>Pipeline Rodando</span>
                  </span>
                )}

                {/* Tags */}
                {tags.map((tag) => {
                  const tName = tag.name.toLowerCase().trim();
                  let styleClass = 'bg-slate-800/80 text-slate-300 border-slate-700/80';
                  if (
                    tName === 'cr-front-end-ok' ||
                    tName === 'cr-front-ok' ||
                    tName === 'front-end-ok'
                  ) {
                    styleClass = 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40';
                  } else if (
                    tName === 'cr-back-end-ok' ||
                    tName === 'cr-backend-ok' ||
                    tName === 'cr-back-ok'
                  ) {
                    styleClass = 'bg-purple-950/80 text-purple-300 border-purple-500/40';
                  } else if (
                    tName.includes('corrigir') ||
                    tName.includes('pendencia') ||
                    tName.includes('pendência')
                  ) {
                    styleClass = 'bg-rose-950/80 text-rose-300 border-rose-500/40';
                  } else if (tName.includes('qa') || tName.includes('homolog')) {
                    styleClass = 'bg-amber-950/80 text-amber-300 border-amber-500/40';
                  }

                  return (
                    <span
                      key={tag.name}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${styleClass} whitespace-nowrap`}
                    >
                      {tag.name}
                    </span>
                  );
                })}

                {/* Solicitante */}
                {task.creator?.username && (
                  <span
                    className="text-[11px] text-slate-400 font-sans truncate max-w-[120px]"
                    title={`Solicitante: ${task.creator.username}`}
                  >
                    • {task.creator.username}
                  </span>
                )}
              </div>
            </div>
          );
        },
      }),
    ],
    []
  );

  const table = useReactTable({
    data: sortedTasks,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const handleRowClick = (selectedId: string) => {
    if (selectedId !== taskId) {
      setTaskId(selectedId);
      setMrId('');
    }
    if (onSelectTask) {
      onSelectTask(selectedId);
    }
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

  const statusOptions: { label: string; value: TaskStatus }[] = [
    { label: 'Code Review', value: 'code-review' },
    { label: 'QA', value: 'qa' },
    { label: 'Correção', value: 'correcao' },
    { label: 'Aprovados', value: 'aprovado' },
    { label: 'Todos', value: 'all' },
  ];

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 rounded-lg border border-slate-800 shadow-xl overflow-hidden relative">
      {/* Header Controls */}
      <div className="p-3.5 border-b border-slate-800 flex flex-col gap-3 bg-slate-950/60">
        {/* Status Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          {statusOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setStatus(opt.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                status === opt.value
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 border border-blue-500/50'
                  : 'bg-slate-800/60 text-slate-400 border border-slate-700/50 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Search & Action Buttons Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[140px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar ID, título ou link ClickUp..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              onPaste={handleSearchPaste}
              className="w-full pl-8 pr-3 py-1 bg-slate-900/90 border border-slate-700/80 rounded-md text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 transition-colors"
              data-testid="search-input"
            />
          </div>

          {isFetching && !isLoading && (
            <div
              className="shrink-0 flex items-center gap-1 text-[10px] text-blue-400 bg-blue-950/60 border border-blue-800/60 px-2 py-1 rounded animate-pulse"
              title="Atualizando em segundo plano"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Sync</span>
            </div>
          )}

          {/* Group By Button [G] */}
          <button
            type="button"
            onClick={() => setGroupBy(!groupBy)}
            data-testid="group-by-btn"
            className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              groupBy
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/25'
                : 'bg-slate-800/60 text-slate-400 border-slate-700/50 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="Atalho [G] para agrupar tarefas por categoria/tipo"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Agrupar {groupBy ? '(Ativo)' : '[G]'}</span>
          </button>

          {/* Sort by change size [S] — menores primeiro */}
          <button
            type="button"
            onClick={() => setSortBySize(!sortBySize)}
            data-testid="sort-by-size-btn"
            className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              sortBySize
                ? 'bg-cyan-600 text-white border-cyan-500 shadow-md shadow-cyan-500/25'
                : 'bg-slate-800/60 text-slate-400 border-slate-700/50 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="Atalho [S] para ordenar pelas MRs com menos linhas modificadas primeiro"
          >
            <ArrowDownNarrowWide className="w-3.5 h-3.5" />
            <span>Menores {sortBySize ? '(Ativo)' : '[S]'}</span>
          </button>

          {/* Quick Filter: Conflitos */}
          {conflictCount > 0 && (
            <button
              type="button"
              onClick={() => setAlertFilter(alertFilter === 'conflicts' ? 'all' : 'conflicts')}
              data-testid="filter-conflicts-btn"
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all border ${
                alertFilter === 'conflicts'
                  ? 'bg-rose-900 text-rose-100 border-rose-500 shadow-md shadow-rose-500/25'
                  : 'bg-rose-950/40 text-rose-300 border-rose-800/60 hover:bg-rose-900/60'
              }`}
              title="Filtrar tarefas com conflitos de merge"
            >
              <GitMerge className="w-3.5 h-3.5 text-rose-400" />
              <span>Conflitos ({conflictCount})</span>
            </button>
          )}

          {/* Quick Filter: Pipeline Falhou */}
          {failedPipelineCount > 0 && (
            <button
              type="button"
              onClick={() => setAlertFilter(alertFilter === 'pipeline_failed' ? 'all' : 'pipeline_failed')}
              data-testid="filter-pipelines-btn"
              className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all border ${
                alertFilter === 'pipeline_failed'
                  ? 'bg-rose-900 text-rose-100 border-rose-500 shadow-md shadow-rose-500/25'
                  : 'bg-rose-950/40 text-rose-300 border-rose-800/60 hover:bg-rose-900/60'
              }`}
              title="Filtrar tarefas com falha na pipeline"
            >
              <XCircle className="w-3.5 h-3.5 text-rose-400" />
              <span>Pipelines Falhando ({failedPipelineCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Body - NO HORIZONTAL SCROLLBAR */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {isLoading ? (
          <div className="p-4 space-y-3" data-testid="task-table-loading">
            <div className="flex items-center justify-between p-3 bg-slate-950/40 rounded border border-slate-800/60 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-1/4" />
              <div className="h-4 bg-slate-800 rounded w-1/2" />
              <div className="h-4 bg-slate-800 rounded w-1/6" />
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-950/40 rounded border border-slate-800/60 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-1/4" />
              <div className="h-4 bg-slate-800 rounded w-1/2" />
              <div className="h-4 bg-slate-800 rounded w-1/6" />
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-950/40 rounded border border-slate-800/60 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-1/4" />
              <div className="h-4 bg-slate-800 rounded w-1/2" />
              <div className="h-4 bg-slate-800 rounded w-1/6" />
            </div>
          </div>
        ) : isError ? (
          <div className="p-8 text-center text-rose-400 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>Erro ao carregar tarefas do ClickUp</span>
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Nenhuma tarefa encontrada com os filtros selecionados.
          </div>
        ) : (
          <table className="w-full text-left border-collapse table-fixed" data-testid="task-table">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-slate-800 bg-slate-950/30 text-xs font-semibold text-slate-400 uppercase tracking-wider"
                >
                  {headerGroup.headers.map((header) => {
                    const isId = header.column.id === 'custom_id';
                    return (
                      <th
                        key={header.id}
                        className={`px-3 py-2.5 ${isId ? 'w-[85px]' : 'w-full'}`}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
              {table.getRowModel().rows.map((row, index) => {
                const isSelected = row.original.id === taskId;
                const currentCat = getTaskCategory(row.original);
                const prevRow = index > 0 ? table.getRowModel().rows[index - 1] : null;
                const prevCat = prevRow ? getTaskCategory(prevRow.original) : null;
                const showCategoryHeader = groupBy && currentCat !== prevCat;
                const catInfo = TASK_CATEGORIES[currentCat];

                return (
                  <React.Fragment key={row.id}>
                    {showCategoryHeader && (
                      <tr className={`border-y ${catInfo.borderClass} ${catInfo.bgClass}`}>
                        <td
                          colSpan={columns.length}
                          className={`px-3 py-2 text-xs font-bold font-mono tracking-wider ${catInfo.textClass}`}
                        >
                          {catInfo.badge}
                        </td>
                      </tr>
                    )}
                    <tr
                      onClick={() => handleRowClick(row.original.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-600/15 text-white border-l-2 border-l-blue-500'
                          : 'hover:bg-slate-800/40 text-slate-300'
                      }`}
                      data-testid={`task-row-${row.original.id}`}
                    >
                      {row.getVisibleCells().map((cell) => {
                        const isId = cell.column.id === 'custom_id';
                        return (
                          <td
                            key={cell.id}
                            className={`px-3 py-2.5 align-top ${isId ? 'w-[85px]' : 'w-full'}`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
