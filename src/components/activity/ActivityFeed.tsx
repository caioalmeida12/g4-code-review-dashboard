import React from 'react';
import { Card } from '../ui/card';
import { Badge } from '../ui/badge';
import { ExternalLink } from 'lucide-react';
import type { CrActionEntry } from '../../types/crAction';
import { buildActivityLinks } from '../../utils/activityLinks';
import { crActionLabel } from '../../utils/crActionStats';
import { ActivityAppBreakdown } from './ActivityAppBreakdown';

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
      <Card
        className="px-4 py-8 text-center text-sm text-muted-foreground"
        data-testid="activity-feed-loading"
      >
        Carregando histórico…
      </Card>
    );
  }

  if (entries.length === 0) {
    return (
      <div
        className="rounded-xl border-dashed border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground"
        data-testid="activity-feed-empty"
      >
        Nenhuma ação do CR Web nesta janela/filtros.
      </div>
    );
  }

  return (
    <ul className="space-y-2" data-testid="activity-feed">
      {entries.map((entry) => {
        const links = buildActivityLinks(entry);
        return (
          <li key={entry.id} data-testid="activity-row">
            <Card className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="border-violet-500/30 bg-violet-500/15 text-violet-700 dark:text-violet-200 uppercase tracking-wide text-[10px]">
                {crActionLabel(entry.action)}
              </Badge>
              {entry.taskCustomId || entry.taskId ? (
                <code className="text-[11px] text-blue-600 dark:text-blue-400">
                  {entry.taskCustomId || entry.taskId}
                </code>
              ) : null}
              {links.clickupHref ? (
                <a
                  href={links.clickupHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200"
                  aria-label="Abrir no ClickUp"
                >
                  ClickUp
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ) : null}
              {links.mrHref ? (
                <a
                  href={links.mrHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200"
                  aria-label={entry.mrIid ? `Abrir MR !${entry.mrIid}` : 'Abrir MR'}
                >
                  {entry.mrIid ? `MR !${entry.mrIid}` : 'MR'}
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ) : entry.mrIid ? (
                <span className="text-[11px] text-muted-foreground">MR !{entry.mrIid}</span>
              ) : null}
              <span className="text-[11px] text-muted-foreground">{formatWhen(entry.timestamp)}</span>
            </div>
            {entry.taskName ? (
              <p className="mt-1 text-sm font-medium text-foreground">{entry.taskName}</p>
            ) : null}
            {entry.detail ? (
              <p className="mt-1 text-xs text-muted-foreground">{entry.detail}</p>
            ) : null}
            <ActivityAppBreakdown entry={entry} />
            </Card>
          </li>
        );
      })}
    </ul>
  );
};
