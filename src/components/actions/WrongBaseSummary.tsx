import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import {
  classifyBaseMismatch,
  expectedTargetLabel,
} from '../../utils/baseClassification';

export interface WrongBaseMrInput {
  iid: number;
  title?: string | null;
  source_branch?: string | null;
  target_branch?: string | null;
  project_path?: string | null;
}

function shortProject(path?: string | null): string | null {
  if (!path) return null;
  const parts = path.split('/').filter(Boolean);
  return parts[parts.length - 1] || path;
}

interface WrongBaseSummaryProps {
  taskTitle: string;
  mrs: WrongBaseMrInput[];
  loading?: boolean;
  /** Prefixo dos data-testid (default: devolver). */
  testIdPrefix?: string;
  className?: string;
}

/**
 * Resumo enxuto: “MR !X mira Y — deveria ser Z”.
 * Usado no DevolverModal e no banner de base errada.
 */
export const WrongBaseSummary: React.FC<WrongBaseSummaryProps> = ({
  taskTitle,
  mrs,
  loading = false,
  testIdPrefix = 'devolver',
  className = '',
}) => {
  const [showOkMrs, setShowOkMrs] = useState(false);
  const expectedTarget = expectedTargetLabel(taskTitle);
  const { wrongRows, okRows } = useMemo(() => {
    const rows = mrs.map((mr) => {
      const mismatch = classifyBaseMismatch(taskTitle, mr.target_branch || '', mr);
      return {
        iid: mr.iid,
        source: (mr.source_branch || '').trim() || '(sem source)',
        target: (mr.target_branch || '').trim() || '(vazio)',
        project: shortProject(mr.project_path),
        ok: mismatch === null,
      };
    });
    return {
      wrongRows: rows.filter((r) => !r.ok),
      okRows: rows.filter((r) => r.ok),
    };
  }, [taskTitle, mrs]);

  if (loading && mrs.length === 0) {
    return (
      <p className={`text-sm text-muted-foreground inline-flex items-center gap-1.5 ${className}`}>
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Carregando MRs…
      </p>
    );
  }

  if (wrongRows.length === 0) {
    return (
      <div className={`space-y-1 ${className}`} data-testid={`${testIdPrefix}-no-wrong`}>
        <p className="text-sm text-foreground">
          Nenhum MR fora de{' '}
          <code className="text-emerald-300" data-testid={`${testIdPrefix}-expected-target`}>
            {expectedTarget}
          </code>
          .
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`} data-testid={`${testIdPrefix}-mr-list`}>
      <p className="text-sm text-foreground leading-snug">
        {wrongRows.length === 1 ? (
          <>
            <span className="font-semibold text-amber-600 dark:text-amber-200">MR !{wrongRows[0].iid}</span>
            {wrongRows[0].project ? (
              <span className="text-muted-foreground"> ({wrongRows[0].project})</span>
            ) : null}{' '}
            mira <code className="text-rose-600 dark:text-rose-300">{wrongRows[0].target}</code>
            {' — '}
            deveria ser{' '}
            <code className="text-emerald-600 dark:text-emerald-300" data-testid={`${testIdPrefix}-expected-target`}>
              {expectedTarget}
            </code>
          </>
        ) : (
          <>
            <span className="font-semibold text-amber-600 dark:text-amber-200">{wrongRows.length} MRs</span> fora de{' '}
            <code className="text-emerald-600 dark:text-emerald-300" data-testid={`${testIdPrefix}-expected-target`}>
              {expectedTarget}
            </code>
          </>
        )}
      </p>

      {wrongRows.length === 1 ? (
        <p
          className="text-xs text-muted-foreground font-mono"
          data-testid={`${testIdPrefix}-mr-${wrongRows[0].iid}`}
          data-base-ok="false"
        >
          {wrongRows[0].source} → {wrongRows[0].target}
        </p>
      ) : (
        <ul className="space-y-2">
          {wrongRows.map((row) => (
            <li
              key={row.iid}
              className="text-sm text-foreground"
              data-testid={`${testIdPrefix}-mr-${row.iid}`}
              data-base-ok="false"
            >
              <span className="font-semibold text-amber-600 dark:text-amber-200">MR !{row.iid}</span>
              {row.project ? (
                <span className="text-muted-foreground text-xs"> · {row.project}</span>
              ) : null}
              <div className="text-xs text-muted-foreground font-mono mt-0.5">
                {row.source} → <span className="text-rose-600 dark:text-rose-300">{row.target}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {okRows.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowOkMrs((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            data-testid={`${testIdPrefix}-ok-mrs-toggle`}
          >
            {showOkMrs ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
            {okRows.length} MR{okRows.length > 1 ? 's' : ''} ok
          </button>
          {showOkMrs && (
            <ul className="mt-1.5 space-y-1 pl-1" data-testid={`${testIdPrefix}-ok-mr-list`}>
              {okRows.map((row) => (
                <li
                  key={row.iid}
                  className="text-xs text-muted-foreground font-mono"
                  data-testid={`${testIdPrefix}-mr-${row.iid}`}
                  data-base-ok="true"
                >
                  MR !{row.iid}
                  {row.project ? ` · ${row.project}` : ''}: {row.source} → {row.target}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
