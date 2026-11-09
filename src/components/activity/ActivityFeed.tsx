import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import type { ActivityEntry, ActivityStatus } from '../../types/activity';

interface ActivityFeedProps {
  entries: ActivityEntry[];
  isLoading?: boolean;
}

const STATUS_TONE: Record<ActivityStatus, string> = {
  started: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  interrupted: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  blocked: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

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

const ActivityRow: React.FC<{ entry: ActivityEntry }> = ({ entry }) => {
  const [open, setOpen] = useState(false);
  const hasDetails = Boolean(entry.summary) || entry.files.length > 0;

  return (
    <li className="rounded-xl border border-slate-800 bg-slate-950/70">
      <button
        type="button"
        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-900/50"
        onClick={() => hasDetails && setOpen((prev) => !prev)}
        disabled={!hasDetails}
        data-testid="activity-row"
      >
        <span className="mt-0.5 text-slate-500">
          {hasDetails ? (
            open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
          ) : (
            <span className="inline-block w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${STATUS_TONE[entry.status]}`}
            >
              {entry.status}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              {entry.tag}
            </span>
            <span className="text-[11px] text-slate-500">{entry.agent}</span>
            <span className="text-[11px] text-slate-600">{formatWhen(entry.timestamp)}</span>
          </div>
          <p className="mt-1 text-sm font-medium text-slate-100">{entry.description}</p>
          {entry.task_ref && (
            <code className="mt-1 inline-block text-[11px] text-blue-300/90">{entry.task_ref}</code>
          )}
        </div>
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-800 px-4 py-3" data-testid="activity-details">
          {entry.summary ? (
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
              {entry.summary}
            </p>
          ) : null}
          {entry.files.length > 0 ? (
            <ul className="space-y-1">
              {entry.files.map((file) => (
                <li
                  key={`${file.path}-${file.action}`}
                  className="flex items-start gap-2 text-[11px] text-slate-400"
                >
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span>
                    <span className="font-semibold text-slate-300">{file.action}</span>{' '}
                    <code className="text-slate-400">{file.path}</code>
                    {file.reason ? <span className="text-slate-500"> — {file.reason}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </li>
  );
};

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
        Nenhuma entrada no período/filtros selecionados.
      </div>
    );
  }

  return (
    <ul className="space-y-2" data-testid="activity-feed">
      {entries.map((entry, index) => (
        <ActivityRow key={`${entry.timestamp}-${entry.task_ref || index}`} entry={entry} />
      ))}
    </ul>
  );
};
