import React, { useState } from 'react';
import type { CrActionAppTouch, CrActionEntry } from '../../types/crAction';
import { isMonorepoProjectPath } from '../../utils/monorepoAppStats';
import { Button } from '../ui/button';

interface ActivityAppBreakdownProps {
  entry: Pick<CrActionEntry, 'mrIid' | 'projectPath' | 'appsTouched' | 'changeSize'>;
  /** Quando true, busca automaticamente se não houver appsTouched. */
  autoLoad?: boolean;
}

function percent(part: number, total: number): string {
  if (!total) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

function AppStatsTable({ apps }: { apps: CrActionAppTouch[] }) {
  const totalLines = apps.reduce((sum, row) => sum + row.additions + row.deletions, 0);
  return (
    <table
      className="w-full text-left text-[11px] text-foreground"
      data-testid="app-breakdown-table"
    >
      <thead>
        <tr className="text-muted-foreground">
          <th className="py-1 pr-2 font-medium">App</th>
          <th className="py-1 pr-2 font-medium">Files</th>
          <th className="py-1 pr-2 font-medium">+</th>
          <th className="py-1 pr-2 font-medium">−</th>
          <th className="py-1 font-medium">%</th>
        </tr>
      </thead>
      <tbody>
        {apps.map((row) => (
          <tr key={row.app} className="border-t border-border">
            <td className="py-1 pr-2 font-mono">{row.app}</td>
            <td className="py-1 pr-2">{row.files}</td>
            <td className="py-1 pr-2 text-emerald-600 dark:text-emerald-400">+{row.additions}</td>
            <td className="py-1 pr-2 text-destructive">−{row.deletions}</td>
            <td className="py-1">{percent(row.additions + row.deletions, totalLines)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function fetchAppStats(
  mrIid: number,
  projectPath?: string,
): Promise<CrActionAppTouch[]> {
  const query = projectPath ? `?projectPath=${encodeURIComponent(projectPath)}` : '';
  const res = await fetch(`/api/gitlab/mrs/${mrIid}/app-stats${query}`);
  if (!res.ok) throw new Error('Falha ao carregar breakdown');
  const data = (await res.json()) as { apps?: CrActionAppTouch[] };
  return data.apps || [];
}

export const ActivityAppBreakdown: React.FC<ActivityAppBreakdownProps> = ({
  entry,
  autoLoad = false,
}) => {
  const [apps, setApps] = useState<CrActionAppTouch[] | null>(entry.appsTouched || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canFetch =
    typeof entry.mrIid === 'number' &&
    Boolean(entry.projectPath) &&
    (isMonorepoProjectPath(entry.projectPath) || Boolean(entry.projectPath));

  React.useEffect(() => {
    if (!autoLoad || apps || !canFetch || typeof entry.mrIid !== 'number') return;
    let cancelled = false;
    setLoading(true);
    fetchAppStats(entry.mrIid, entry.projectPath)
      .then((rows) => {
        if (!cancelled) setApps(rows);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || 'Erro');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [autoLoad, apps, canFetch, entry.mrIid, entry.projectPath]);

  const load = async () => {
    if (typeof entry.mrIid !== 'number') return;
    setLoading(true);
    setError(null);
    try {
      setApps(await fetchAppStats(entry.mrIid, entry.projectPath));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (!canFetch && !(apps && apps.length > 0)) return null;

  return (
    <div className="pt-1" data-testid="app-breakdown-wrapper">
      <p className="text-[11px] text-muted-foreground mb-1.5">Apps tocados</p>
      {apps && apps.length > 0 ? (
        <AppStatsTable apps={apps} />
      ) : (
        <div data-testid="app-breakdown-lazy">
          {error ? <p className="text-[11px] text-destructive mb-2">{error}</p> : null}
          <Button type="button" variant="ghost" size="xs" onClick={load} disabled={loading}>
            {loading ? 'Carregando breakdown…' : 'Ver breakdown por app'}
          </Button>
        </div>
      )}
    </div>
  );
};