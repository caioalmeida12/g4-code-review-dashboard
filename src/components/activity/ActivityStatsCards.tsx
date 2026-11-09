import React from 'react';
import {
  Activity,
  CheckCircle2,
  FolderKanban,
  ListTodo,
  Undo2,
} from 'lucide-react';
import type { CrActionStats, CrActionType } from '../../types/crAction';
import { crActionLabel } from '../../utils/crActionStats';

interface ActivityStatsCardsProps {
  stats?: CrActionStats;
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
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-100">{value}</p>
        </div>
        <div className={`rounded-lg border p-2 ${tone}`}>{icon}</div>
      </div>
    </div>
  );
}

export const ActivityStatsCards: React.FC<ActivityStatsCardsProps> = ({ stats, days }) => {
  const byAction = Object.entries(stats?.byAction || {}).sort((a, b) => b[1] - a[1]) as Array<
    [CrActionType, number]
  >;
  const tasks = stats?.tasksTouched || [];
  const returned =
    (stats?.byAction.devolver || 0) +
    (stats?.byAction.return_pipeline || 0) +
    (stats?.byAction.return_conflict || 0) +
    (stats?.byAction.flush_return || 0);
  const advanced =
    (stats?.byAction.approve_mr || 0) +
    (stats?.byAction.merge_mr || 0) +
    (stats?.byAction.flush_advance || 0);

  const maxAction = Math.max(...byAction.map(([, count]) => count), 1);

  return (
    <section className="space-y-4" data-testid="activity-dashboard">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label={`Ações (${days}d)`}
          value={stats?.total ?? 0}
          icon={<Activity className="h-4 w-4" />}
          tone="border-blue-500/30 bg-blue-500/10 text-blue-300"
        />
        <StatCard
          label="Hoje"
          value={stats?.todayTotal ?? 0}
          icon={<ListTodo className="h-4 w-4" />}
          tone="border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
        />
        <StatCard
          label="Tarefas tocadas"
          value={stats?.uniqueTasks ?? 0}
          icon={<FolderKanban className="h-4 w-4" />}
          tone="border-violet-500/30 bg-violet-500/10 text-violet-300"
        />
        <StatCard
          label="Avanços"
          value={advanced}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
        />
        <StatCard
          label="Devoluções"
          value={returned}
          icon={<Undo2 className="h-4 w-4" />}
          tone="border-amber-500/30 bg-amber-500/10 text-amber-300"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Por tipo de ação
          </h3>
          {byAction.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Ainda sem ações registradas nesta janela. Use o CR normalmente (aprovar, devolver,
              flush…) e elas aparecem aqui.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {byAction.map(([action, count]) => (
                <li key={action}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">{crActionLabel(action)}</span>
                    <span className="tabular-nums text-slate-400">{count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-blue-500/80"
                      style={{ width: `${Math.max(8, (count / maxAction) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tarefas manipuladas
          </h3>
          {tasks.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nenhuma tarefa na janela.</p>
          ) : (
            <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {tasks.map((task) => (
                <li
                  key={task.taskId}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="truncate text-[11px] text-blue-300">
                      {task.taskCustomId || task.taskId}
                    </code>
                    <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {task.actionCount}× · {crActionLabel(task.lastAction)}
                    </span>
                  </div>
                  {task.taskName ? (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-300">{task.taskName}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
