import React, { useMemo, useState } from 'react';
import { History, RefreshCw, Loader2, GitPullRequest } from 'lucide-react';
import { ActivityStatsCards } from '../components/activity/ActivityStatsCards';
import { ActivityFiltersBar } from '../components/activity/ActivityFilters';
import { ActivityFeed } from '../components/activity/ActivityFeed';
import { AppNav } from '../components/layout/AppNav';
import { useActivity } from '../hooks/entities/useActivity';
import type { AppPage } from '../hooks/useAppPage';
import type { ActivityFilters } from '../types/activity';

interface ActivityDashboardProps {
  page: AppPage;
  onChangePage: (page: AppPage) => void;
}

export const ActivityDashboard: React.FC<ActivityDashboardProps> = ({ page, onChangePage }) => {
  const [filters, setFilters] = useState<ActivityFilters>({ days: 7, tag: '', status: '', agent: '', q: '' });
  const { entries, stats, meta, isLoading, isFetching, isError, error, refetch } = useActivity(filters);

  const availableTags = useMemo(
    () => Object.keys(stats?.byTag || {}).sort((a, b) => a.localeCompare(b)),
    [stats],
  );
  const availableAgents = useMemo(
    () => Object.keys(stats?.byAgent || {}).sort((a, b) => a.localeCompare(b)),
    [stats],
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100" data-testid="activity-page">
      <header className="relative flex items-center justify-between overflow-hidden border-b border-slate-800 bg-slate-950 px-6 py-3 shadow-md">
        {isFetching && (
          <div className="absolute left-0 right-0 top-0 h-1 animate-pulse bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600" />
        )}

        <div className="flex items-center gap-4">
          <div className="rounded-lg border border-violet-500/30 bg-violet-600/20 p-2 text-violet-300">
            <History className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-100">Atividade</h1>
              <span className="rounded-full border border-violet-800 bg-violet-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-violet-300">
                GCH LOG
              </span>
              {isFetching && (
                <span className="hidden items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-300 animate-pulse md:inline-flex">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Atualizando…
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Histórico e dashboard do que você e os agentes estão fazendo
              {meta ? ` · ${meta.from} → ${meta.to}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <AppNav page={page} onChange={onChangePage} />
          <button
            type="button"
            onClick={() => onChangePage('review')}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:bg-blue-500"
            title="Voltar para o Code Review"
            data-testid="goto-code-review-btn"
          >
            <GitPullRequest className="h-3.5 w-3.5" />
            <span>Code Review</span>
          </button>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className={`flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 p-2 text-xs font-medium text-slate-300 transition-all hover:bg-slate-800 ${
              isFetching ? 'cursor-not-allowed opacity-70' : ''
            }`}
            data-testid="activity-refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-blue-400 ${isFetching ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isFetching ? 'Atualizando…' : 'Atualizar'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
        {isError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {(error as Error)?.message || 'Falha ao carregar atividade'}
          </div>
        ) : null}

        <ActivityStatsCards stats={stats} days={filters.days || 7} />

        <ActivityFiltersBar
          value={filters}
          onChange={setFilters}
          availableTags={availableTags}
          availableAgents={availableAgents}
        />

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">Histórico</h2>
            <span className="text-xs text-slate-500">{entries.length} entradas</span>
          </div>
          <ActivityFeed entries={entries} isLoading={isLoading} />
        </section>
      </main>
    </div>
  );
};
