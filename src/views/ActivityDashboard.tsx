import React, { useMemo, useState } from 'react';
import { LayoutDashboard, RefreshCw, Loader2 } from 'lucide-react';
import { ActivityStatsCards } from '../components/activity/ActivityStatsCards';
import { ActivityFiltersBar } from '../components/activity/ActivityFilters';
import { ActivityFeed } from '../components/activity/ActivityFeed';
import { ActivityCalendar } from '../components/activity/ActivityCalendar';
import { AppNav } from '../components/layout/AppNav';
import { useCrActionsHistory } from '../hooks/entities/useCrActionsHistory';
import type { AppPage } from '../hooks/useAppPage';
import type { CrActionFilters, CrActionType } from '../types/crAction';
import { buildCrActionStats } from '../utils/crActionStats';

interface ActivityDashboardProps {
  page: AppPage;
  onChangePage: (page: AppPage) => void;
}

const CALENDAR_DAYS = 365;

export const ActivityDashboard: React.FC<ActivityDashboardProps> = ({ page, onChangePage }) => {
  const [filters, setFilters] = useState<CrActionFilters>({
    days: CALENDAR_DAYS,
    action: '',
    q: '',
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const { entries, stats, meta, isLoading, isFetching, isError, error, refetch } =
    useCrActionsHistory(filters);

  const availableActions = useMemo(
    () => Object.keys(stats?.byAction || {}).sort() as CrActionType[],
    [stats],
  );

  const feedEntries = useMemo(() => {
    if (!selectedDate) return entries;
    return entries.filter((entry) => entry.timestamp.slice(0, 10) === selectedDate);
  }, [entries, selectedDate]);

  const feedStats = useMemo(() => {
    if (!selectedDate) return stats;
    return buildCrActionStats(feedEntries, selectedDate);
  }, [selectedDate, stats, feedEntries]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100" data-testid="activity-page">
      <header className="relative flex items-center justify-between overflow-hidden border-b border-slate-800 bg-slate-950 px-6 py-3 shadow-md">
        {isFetching && (
          <div className="absolute left-0 right-0 top-0 h-1 animate-pulse bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600" />
        )}

        <div className="flex items-center gap-4">
          <div className="rounded-lg border border-violet-500/30 bg-violet-600/20 p-2 text-violet-300">
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-100">
                Dashboard de ações
              </h1>
              <span className="rounded-full border border-violet-800 bg-violet-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-violet-300">
                CR WEB
              </span>
              {isFetching && (
                <span className="hidden items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-300 animate-pulse md:inline-flex">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Atualizando…
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Histórico e estatísticas do que você fez neste app
              {meta ? ` · ${meta.from} → ${meta.to}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <AppNav page={page} onChange={onChangePage} />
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
            {(error as Error)?.message || 'Falha ao carregar histórico de ações'}
          </div>
        ) : null}

        <ActivityCalendar
          entries={entries}
          weeks={53}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />

        <ActivityStatsCards
          stats={feedStats}
          days={selectedDate ? 1 : filters.days || CALENDAR_DAYS}
        />

        <ActivityFiltersBar
          value={filters}
          onChange={(next) => {
            setSelectedDate(null);
            setFilters(next);
          }}
          availableActions={availableActions}
        />

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">
              Histórico de ações
              {selectedDate ? ` · ${selectedDate}` : ''}
            </h2>
            <span className="text-xs text-slate-500">{feedEntries.length} entradas</span>
          </div>
          <ActivityFeed entries={feedEntries} isLoading={isLoading} />
        </section>
      </main>
    </div>
  );
};
