import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { Button } from '../ui/button';
import { useCrActionsHistory } from '../../hooks/entities/useCrActionsHistory';
import {
  buildBatchFeedback,
  type BatchFeedbackMode,
  type BatchFeedbackTask,
} from '../../utils/buildBatchFeedback';

interface BatchFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: BatchFeedbackTask[];
  refOrder?: string[];
}

export const BatchFeedbackModal: React.FC<BatchFeedbackModalProps> = ({
  isOpen,
  onClose,
  tasks,
  refOrder,
}) => {
  const { entries, isLoading } = useCrActionsHistory({ days: 7 });
  const [mode, setMode] = useState<BatchFeedbackMode>('short');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  const generated = useMemo(
    () => buildBatchFeedback({ tasks, actions: entries, mode, refOrder }),
    [tasks, entries, mode, refOrder],
  );

  useEffect(() => {
    setText(generated);
  }, [generated]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="cr-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      data-testid="batch-feedback-modal"
    >
      <div
        className="cr-modal-panel bg-card border rounded-xl w-full max-w-xl shadow-2xl overflow-hidden text-foreground flex flex-col max-h-[85vh]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="p-4 border-b bg-muted/70 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Feedback do lote</h2>
            <p className="text-[11px] text-muted-foreground">
              {tasks.length} {tasks.length === 1 ? 'tarefa' : 'tarefas'}
              {isLoading ? ' · carregando histórico' : ''}
            </p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Fechar">
            <X className="size-4" />
          </Button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant={mode === 'short' ? 'secondary' : 'ghost'}
              onClick={() => setMode('short')}
              data-testid="feedback-mode-short"
            >
              Curto
            </Button>
            <Button
              type="button"
              size="xs"
              variant={mode === 'detailed' ? 'secondary' : 'ghost'}
              onClick={() => setMode('detailed')}
              data-testid="feedback-mode-detailed"
            >
              Detalhado
            </Button>
          </div>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            data-testid="feedback-text"
            className="min-h-48 w-full rounded-md border bg-background px-3 py-2 text-xs font-mono"
          />
        </div>

        <div className="p-4 border-t flex justify-end">
          <Button type="button" size="sm" onClick={() => void handleCopy()} data-testid="copy-feedback-btn">
            {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
            {copied ? 'Copiado!' : 'Copiar feedback'}
          </Button>
        </div>
      </div>
    </div>
  );
};
