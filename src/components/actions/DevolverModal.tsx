import React, { useEffect, useMemo, useState } from 'react';
import { X, RotateCcw, Loader2 } from 'lucide-react';
import { RETURN_REASONS, type ReturnReasonId } from '../../utils/mergePolicy';
import { listWrongBaseBranches } from '../../utils/baseClassification';
import { useReturnWithReason } from '../../hooks/entities/useCRActions';
import { useTaskMRs } from '../../hooks/entities/useMRs';
import { WrongBaseSummary } from './WrongBaseSummary';

const BASE_REASON_IDS: ReturnReasonId[] = [
  'homolog_wrong_base',
  'feature_on_pre_release',
  'feature_wrong_base',
  'antecipar_wrong_base',
];

interface DevolverModalProps {
  isOpen: boolean;
  taskId: string;
  taskCustomId?: string;
  /** Título da task — usado para listar branches erradas no comentário. */
  taskName?: string;
  initialReasonId?: ReturnReasonId;
  onClose: () => void;
  onSuccess?: () => void;
}

export const DevolverModal: React.FC<DevolverModalProps> = ({
  isOpen,
  taskId,
  taskCustomId,
  taskName,
  initialReasonId = 'other',
  onClose,
  onSuccess,
}) => {
  const [reasonId, setReasonId] = useState<ReturnReasonId>(initialReasonId);
  const [otherText, setOtherText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const returnMutation = useReturnWithReason();
  const { mrs, isLoading: mrsLoading, isFetching: mrsFetching } = useTaskMRs(
    isOpen ? taskId : '',
  );

  useEffect(() => {
    if (isOpen) {
      setReasonId(initialReasonId);
      setOtherText('');
      setError(null);
    }
  }, [isOpen, initialReasonId]);

  const showBaseContext = BASE_REASON_IDS.includes(reasonId);
  const wrongBases = useMemo(
    () => (taskName ? listWrongBaseBranches(taskName, mrs) : []),
    [taskName, mrs],
  );

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setError(null);
    if (reasonId === 'other' && !otherText.trim()) {
      setError('Informe um detalhe curto para o motivo "Outro".');
      return;
    }
    try {
      await returnMutation.mutateAsync({
        taskId,
        reasonId,
        otherText: reasonId === 'other' ? otherText : undefined,
        wrongBases: showBaseContext ? wrongBases : undefined,
      });
      onSuccess?.();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Falha ao devolver pedindo correção');
    }
  };

  const mrsBusy = (mrsLoading || mrsFetching) && mrs.length === 0;

  return (
    <div
      className="cr-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      data-testid="devolver-modal"
    >
      <div className="cr-modal-panel bg-card border rounded-xl w-full max-w-md shadow-2xl overflow-hidden text-foreground">
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-amber-400" />
            Devolver pedindo correção
            {taskCustomId ? ` — ${taskCustomId}` : ''}
          </h2>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <label className="block text-xs text-muted-foreground font-medium">
            Motivo
            <select
              data-testid="devolver-reason-select"
              className="mt-1 w-full bg-background border rounded-md px-2 py-1.5 text-sm text-foreground"
              value={reasonId}
              onChange={(e) => setReasonId(e.target.value as ReturnReasonId)}
            >
              {RETURN_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          {reasonId === 'other' && (
            <label className="block text-xs text-muted-foreground font-medium">
              Detalhe
              <input
                data-testid="devolver-other-text"
                className="mt-1 w-full bg-background border rounded-md px-2 py-1.5 text-sm text-foreground"
                value={otherText}
                onChange={(e) => setOtherText(e.target.value)}
                placeholder="Texto curto"
              />
            </label>
          )}

          {showBaseContext && (
            <div
              className="rounded-lg border-amber-600/40 bg-amber-500/10 p-3 dark:border-amber-800/50 dark:bg-amber-950/20"
              data-testid="devolver-base-context"
            >
              {!taskName ? (
                <p className="text-sm text-amber-200/90">
                  Título da task indisponível — não deu para classificar a base.
                </p>
              ) : (
                <WrongBaseSummary
                  taskTitle={taskName}
                  mrs={mrs}
                  loading={mrsBusy}
                  testIdPrefix="devolver"
                />
              )}
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-400" data-testid="devolver-error">
              {error}
            </p>
          )}
        </div>

        <div className="p-4 border-t flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded bg-muted text-foreground hover:bg-accent"
          >
            Cancelar
          </button>
          <span
            className="inline-flex"
            title={
              returnMutation.isPending ? 'Aguardando devolução…' : undefined
            }
          >
            <button
              type="button"
              data-testid="confirm-devolver-btn"
              onClick={handleSubmit}
              disabled={returnMutation.isPending}
              title={
                returnMutation.isPending ? 'Aguardando devolução…' : undefined
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded bg-amber-600 text-white font-semibold hover:bg-amber-500 disabled:opacity-50"
            >
              {returnMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              Devolver
            </button>
          </span>
        </div>
      </div>
    </div>
  );
};
