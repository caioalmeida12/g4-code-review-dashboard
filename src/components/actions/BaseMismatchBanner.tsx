import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { BaseMismatchReason } from '../../utils/baseClassification';
import { WrongBaseSummary, type WrongBaseMrInput } from './WrongBaseSummary';

interface BaseMismatchBannerProps {
  reason: BaseMismatchReason;
  taskTitle: string;
  actualTarget: string;
  mrs?: WrongBaseMrInput[];
  mrsLoading?: boolean;
  onDevolver?: () => void;
  devolverLabel?: string;
}

export const BaseMismatchBanner: React.FC<BaseMismatchBannerProps> = ({
  reason: _reason,
  taskTitle,
  actualTarget: _actualTarget,
  mrs = [],
  mrsLoading = false,
  onDevolver,
  devolverLabel = 'Devolver pedindo correção de base',
}) => {
  return (
    <div
      className="w-full rounded-lg border-amber-600/40 bg-amber-500/10 p-3 space-y-3 dark:border-amber-700/80 dark:bg-amber-950/70"
      data-testid="base-mismatch-banner"
      role="alert"
    >
      <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-semibold text-amber-900 dark:text-amber-100">Base do MR incorreta</p>
          <WrongBaseSummary
            taskTitle={taskTitle}
            mrs={mrs}
            loading={mrsLoading}
            testIdPrefix="banner"
          />
          <p className="text-[10px] text-amber-700/90 dark:text-amber-200/70">
            Migração/retarget é do dev dono da task. Não mergear nem avançar para QA.
          </p>
        </div>
      </div>
      {onDevolver && (
        <button
          type="button"
          onClick={onDevolver}
          className="inline-flex items-center gap-1.5 text-xs text-white bg-amber-600 hover:bg-amber-500 font-semibold px-3 py-1.5 rounded transition-colors"
          data-testid="base-mismatch-devolver-btn"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {devolverLabel}
        </button>
      )}
    </div>
  );
};
