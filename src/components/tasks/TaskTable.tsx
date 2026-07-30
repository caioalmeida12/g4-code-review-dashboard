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
import { Search, AlertCircle, Loader2, Layers } from 'lucide-react';

const columnHelper = createColumnHelper<ClickUpTask>();

interface TaskTableProps {
  onSelectTask?: (taskId: string) => void;
}

export const TaskTable: React.FC<TaskTableProps> = ({ onSelectTask }) => {
  const { status, setStatus, search, setSearch, taskId, setTaskId, setMrId, groupBy, setGroupBy } =
    useTaskUrlParams();
  const { tasks, isLoading, isFetching, isError } = useTasks({ status, search });

  // Keybinding [G] para alternar agrupamento por tipo/categoria (mesmo atalho da TUI)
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
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [groupBy, setGroupBy]);

  const sortedTasks = React.useMemo(() => {
    if (!groupBy) return tasks;
    return [...tasks].sort((a, b) => {
      const catA = TASK_CATEGORIES[getTaskCategory(a)].order;
      const catB = TASK_CATEGORIES[getTaskCategory(b)].order;
      return catA - catB;
    });
  }, [tasks, groupBy]);

  const columns = React.useMemo(
    () => [
      columnHelper.accessor('custom_id', {
        header: 'ID',
        cell: (info) => (
          <span className="font-mono text-xs font-semibold text-slate-400">
            {info.getValue() || info.row.original.id}
          </span>
        ),
      }),
      columnHelper.accessor('name', {
        header: 'Tarefa',
        cell: (info) => (
          <div className="flex flex-col">
            <span className="font-medium text-slate-100">{info.getValue()}</span>
            {info.row.original.mr_urls && info.row.original.mr_urls.length > 0 && (
              <span className="text-xs text-blue-400">
                {info.row.original.mr_urls.length} MR(s) associado(s)
              </span>
            )}
          </div>
        ),
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => {
          const rawStatus = info.getValue()?.status || 'Code Review';
          const val = rawStatus.toLowerCase();
          let colorClass = 'bg-amber-950/80 text-amber-300 border-amber-500/40';
          if (val === 'qa') colorClass = 'bg-purple-950/80 text-purple-300 border-purple-500/40';
          if (val === 'em correção' || val === 'correção')
            colorClass = 'bg-rose-950/80 text-rose-300 border-rose-500/40';
          if (val === 'aprovado' || val === 'concluido')
            colorClass = 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40';

          return (
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${colorClass} whitespace-nowrap inline-block shadow-sm`}
            >
              {rawStatus}
            </span>
          );
        },
      }),
      columnHelper.accessor('tags', {
        header: 'Tags',
        cell: (info) => {
          const tags = info.getValue() || [];
          if (tags.length === 0) {
            return <span className="text-slate-600 text-xs italic">Sem tags</span>;
          }
          return (
            <div className="flex flex-wrap gap-1 max-w-[240px]">
              {tags.map((tag) => {
                const tName = tag.name.toLowerCase().trim();
                let styleClass = 'bg-slate-800 text-slate-200 border-slate-700';
                if (tName === 'cr-front-end-ok' || tName === 'cr-front-ok' || tName === 'front-end-ok') {
                  styleClass = 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50';
                } else if (tName === 'cr-back-end-ok' || tName === 'cr-backend-ok' || tName === 'cr-back-ok') {
                  styleClass = 'bg-purple-950/90 text-purple-300 border-purple-500/50';
                } else if (
                  tName.includes('corrigir') ||
                  tName.includes('pendencia') ||
                  tName.includes('pendência')
                ) {
                  styleClass = 'bg-rose-950/90 text-rose-300 border-rose-500/50';
                } else if (tName.includes('qa') || tName.includes('homolog')) {
                  styleClass = 'bg-amber-950/90 text-amber-300 border-amber-500/50';
                }

                return (
                  <span
                    key={tag.name}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium border ${styleClass} whitespace-nowrap shadow-sm`}
                  >
                    {tag.name}
                  </span>
                );
              })}
            </div>
          );
        },
      }),
      columnHelper.accessor('creator', {
        header: 'Solicitante',
        cell: (info) => (
          <span className="text-xs text-slate-300">{info.getValue()?.username}</span>
        ),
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
      <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-950/50">
        <div className="flex items-center gap-2">
          {statusOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setStatus(opt.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                status === opt.value
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}

          {/* Group By Button [G] */}
          <button
            type="button"
            onClick={() => setGroupBy(!groupBy)}
            data-testid="group-by-btn"
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
              groupBy
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="Atalho [G] para agrupar tarefas por categoria/tipo"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Agrupar {groupBy ? '(Ativo)' : '[G]'}</span>
          </button>
        </div>

        <div className="relative flex-1 max-w-xs flex items-center gap-2">
          <div className="relative w-full">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por ID, título..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 bg-slate-800/90 border border-slate-700/80 rounded-md text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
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
        </div>
      </div>

      {/* Table Body */}
      <div className="flex-1 overflow-auto">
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
          <table className="w-full text-left border-collapse" data-testid="task-table">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-slate-800 bg-slate-950/30 text-xs font-semibold text-slate-400 uppercase tracking-wider"
                >
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-4 py-3">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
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
                          className={`px-4 py-2 text-xs font-bold font-mono tracking-wider ${catInfo.textClass}`}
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
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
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
