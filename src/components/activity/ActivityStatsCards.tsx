import React from 'react';
import {
  Activity,
  CheckCircle2,
  CirclePause,
  OctagonAlert,
  PlayCircle,
  FolderOpen,
} from 'lucide-react';
import type { ActivityStats } from '../../types/activity';

interface ActivityStatsCardsProps {
  stats?: ActivityStats;
  days: number;
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">{label}</p>
          <p className="mt-1 text-2xl font-bold text-slate-100 tabular-nums">{value}</p>
        </div>
        <div className={`rounded-lg border p-2 ${tone}`}>{icon}</div>
      </div>
    </div>
  );
}

function BreakdownList({
  title,
  items,
}: {
  title: string;
  items: Array<[string, number]>;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
        <p className="mt-3 text-sm text-slate-500">Sem dados na janela.</p>
      </div>
    );
  }

  const max = Math.max(...items.map(([, count]) => count), 1);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map(([name, count]) => (
          <li key={name}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">{name}</span>
              <span className="tabular-nums text-slate-400">{count}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full rounded-full bg-blue-500/80"
                style={{ width: `${Math.max(8, (count / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const ActivityStatsCards: React.FC<ActivityStatsCardsProps> = ({ stats, days }) => {
  const byStatus = stats?.byStatus || {
    started: 0,
    completed: 0,
    interrupted: 0,
    blocked: 0,
  };
  const byTag = Object.entries(stats?.byTag || {}).sort((a, b) => b[1] - a[1]);
  const byAgent = Object.entries(stats?.byAgent || {}).sort((a, b) => b[1] - a[1]);
  const openRefs = stats?.openTaskRefs || [];

  return (
    <section className="space-y-4" data-testid="activity-dashboard">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label={`Total (${days}d)`}
          value={stats?.total ?? 0}
          icon={<Activity className="w-4 h-4" />}
          tone="border-blue-500/30 bg-blue-500/10 text-blue-300"
        />
        <StatCard
          label="Hoje"
          value={stats?.todayTotal ?? 0}
          icon={<PlayCircle className="w-4 h-4" />}
          tone="border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
        />
        <StatCard
          label="Completed"
          value={byStatus.completed}
          icon={<CheckCircle2 className="w-4 h-4" />}
          tone="border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
        />
        <StatCard
          label="Interrupted"
          value={byStatus.interrupted}
          icon={<CirclePause className="w-4 h-4" />}
          tone="border-amber-500/30 bg-amber-500/10 text-amber-300"
        />
        <StatCard
          label="Blocked"
          value={byStatus.blocked}
          icon={<OctagonAlert className="w-4 h-4" />}
          tone="border-rose-500/30 bg-rose-500/10 text-rose-300"
        />
        <StatCard
          label="Refs abertas"
          value={openRefs.length}
          icon={<FolderOpen className="w-4 h-4" />}
          tone="border-violet-500/30 bg-violet-500/10 text-violet-300"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <BreakdownList title="Por tag" items={byTag} />
        <BreakdownList title="Por agente" items={byAgent} />
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Task refs em andamento
          </h3>
          {openRefs.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nenhuma ref aberta na janela.</p>
          ) : (
            <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {openRefs.map((item) => (
                <li
                  key={item.task_ref}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="truncate text-[11px] text-blue-300">{item.task_ref}</code>
                    <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {item.tag}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-300">{item.description}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
