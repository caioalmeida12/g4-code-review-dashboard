import React from 'react';
import type { CrActionEntry } from '../../types/crAction';
import { crActionLabel } from '../../utils/crActionStats';

interface ActivityFeedProps {
  entries: CrActionEntry[];
  isLoading?: boolean;
}

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ActivityFeed: React.FC<ActivityFeedProps> = ({ entries, isLoading }) => {
  if (isLoading) {
    return (
      <div
        className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-8 text-center text-sm text-slate-400"
        data-testid="activity-feed-loading"
      >
        Carregando histórico…
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div
        className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-500"
        data-testid="activity-feed-empty"
      >
        Nenhuma ação do CR Web nesta janela/filtros.
      </div>
    );
  }

  return (
    <ul className="space-y-2" data-testid="activity-feed">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3"
          data-testid="activity-row"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-200">
              {crActionLabel(entry.action)}
            </span>
            {entry.taskCustomId || entry.taskId ? (
              <code className="text-[11px] text-blue-300">
                {entry.taskCustomId || entry.taskId}
              </code>
            ) : null}
            {entry.mrIid ? (
              <span className="text-[11px] text-slate-400">MR !{entry.mrIid}</span>
            ) : null}
            <span className="text-[11px] text-slate-600">{formatWhen(entry.timestamp)}</span>
          </div>
          {entry.taskName ? (
            <p className="mt-1 text-sm font-medium text-slate-100">{entry.taskName}</p>
          ) : null}
          {entry.detail ? (
            <p className="mt-1 text-xs text-slate-400">{entry.detail}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
};
