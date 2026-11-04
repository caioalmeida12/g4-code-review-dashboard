import React, { useEffect, useState } from 'react';
import { X, RotateCcw, Loader2 } from 'lucide-react';
import { RETURN_REASONS, type ReturnReasonId } from '../../utils/mergePolicy';
import { useReturnWithReason } from '../../hooks/entities/useCRActions';

interface DevolverModalProps {
  isOpen: boolean;
  taskId: string;
  taskCustomId?: string;
  initialReasonId?: ReturnReasonId;
  onClose: () => void;
  onSuccess?: () => void;
}

export const DevolverModal: React.FC<DevolverModalProps> = ({
  isOpen,
  taskId,
  taskCustomId,
  initialReasonId = 'other',
  onClose,
  onSuccess,
}) => {
  const [reasonId, setReasonId] = useState<ReturnReasonId>(initialReasonId);
  const [otherText, setOtherText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const returnMutation = useReturnWithReason();

  useEffect(() => {
    if (isOpen) {
      setReasonId(initialReasonId);
      setOtherText('');
      setError(null);
    }
  }, [isOpen, initialReasonId]);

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
      });
      onSuccess?.();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Falha ao devolver pedindo correção');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      data-testid="devolver-modal"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-amber-400" />
            Devolver pedindo correção
            {taskCustomId ? ` — ${taskCustomId}` : ''}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <label className="block text-xs text-slate-400 font-medium">
            Motivo
            <select
              data-testid="devolver-reason-select"
              className="mt-1 w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-100"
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
            <label className="block text-xs text-slate-400 font-medium">
              Detalhe
              <input
                data-testid="devolver-other-text"
                className="mt-1 w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-100"
                value={otherText}
                onChange={(e) => setOtherText(e.target.value)}
                placeholder="Texto curto"
              />
            </label>
          )}

          {error && (
            <p className="text-xs text-rose-400" data-testid="devolver-error">
              {error}
            </p>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="confirm-devolver-btn"
            onClick={handleSubmit}
            disabled={returnMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded bg-amber-600 text-white font-semibold hover:bg-amber-500 disabled:opacity-50"
          >
            {returnMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            Devolver
          </button>
        </div>
      </div>
    </div>
  );
};
