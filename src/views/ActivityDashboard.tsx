import React, { useMemo, useState } from 'react';
import { ActivityStatsCards } from '../components/activity/ActivityStatsCards';
import { ActivityFiltersBar } from '../components/activity/ActivityFilters';
import { ActivityFeed } from '../components/activity/ActivityFeed';
import { ActivityCalendar } from '../components/activity/ActivityCalendar';
import { Header } from '../components/layout/Header';
import { BranchMapModal } from '../components/actions/BranchMapModal';
import { useBranchMap } from '../hooks/entities/useBranchMap';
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
  const [isBranchMapOpen, setIsBranchMapOpen] = useState(false);
  useBranchMap();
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
    <div className="flex min-h-screen flex-col bg-background text-foreground" data-testid="activity-page">
      <Header
        page={page}
        onChangePage={onChangePage}
        isFetching={isFetching}
        onRefresh={() => void refetch()}
        onOpenBranchMap={() => setIsBranchMapOpen(true)}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
        <div className="space-y-1">
          <h1 className="text-base font-bold tracking-tight text-foreground">Dashboard de ações</h1>
          <p className="text-xs text-muted-foreground">
            Histórico e estatísticas do que você fez neste app
            {meta ? ` · ${meta.from} → ${meta.to}` : ''}
          </p>
        </div>

        {isError ? (
          <div className="rounded-xl border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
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
            <h2 className="text-sm font-semibold text-foreground">
              Histórico de ações
              {selectedDate ? ` · ${selectedDate}` : ''}
            </h2>
            <span className="text-xs text-muted-foreground">{feedEntries.length} entradas</span>
          </div>
          <ActivityFeed entries={feedEntries} isLoading={isLoading} />
        </section>
      </main>

      <BranchMapModal isOpen={isBranchMapOpen} onClose={() => setIsBranchMapOpen(false)} />
    </div>
  );
};