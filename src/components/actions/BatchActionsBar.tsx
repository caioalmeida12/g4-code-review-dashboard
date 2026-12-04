import React, { useState } from 'react';
import { useTagTask, useUpdateTaskStatus } from '../../hooks/entities/useCRActions';
import { CheckCheck, X, Loader2, Layers } from 'lucide-react';

interface BatchActionsBarProps {
  selectedTaskIds: string[];
  onClearSelection: () => void;
  onSuccess: () => void;
}

export const BatchActionsBar: React.FC<BatchActionsBarProps> = ({
  selectedTaskIds,
  onClearSelection,
  onSuccess,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const tagTaskMutation = useTagTask();
  const updateStatusMutation = useUpdateTaskStatus();

  if (selectedTaskIds.length === 0) return null;

  const handleBatchApprove = async () => {
    setIsProcessing(true);
    try {
      for (const taskId of selectedTaskIds) {
        await tagTaskMutation.mutateAsync({ taskId, tag: 'cr-front-end-ok' });
        await updateStatusMutation.mutateAsync({ taskId, status: 'qa' });
      }
      onSuccess();
      onClearSelection();
    } catch (err) {
      console.error('Erro na ação em lote:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBatchApproveWithoutAdvancing = async () => {
    setIsProcessing(true);
    try {
      for (const taskId of selectedTaskIds) {
        await tagTaskMutation.mutateAsync({ taskId, tag: 'cr-front-end-ok' });
        await updateStatusMutation.mutateAsync({ taskId, status: 'code review' });
      }
      onSuccess();
      onClearSelection();
    } catch (err) {
      console.error('Erro na ação em lote sem avançar:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900/90 border border-slate-700/80 shadow-2xl rounded-full px-5 py-2.5 backdrop-blur-md flex items-center gap-4 text-xs animate-in slide-in-from-bottom duration-300"
      data-testid="batch-actions-bar"
    >
      <div className="flex items-center gap-2 font-medium text-slate-200">
        <Layers className="w-4 h-4 text-blue-400" />
        <span>
          <strong className="text-white font-semibold">{selectedTaskIds.length}</strong>{' '}
          {selectedTaskIds.length === 1 ? 'tarefa selecionada' : 'tarefas selecionadas'}
        </span>
      </div>

      <div className="h-4 w-px bg-slate-700" />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleBatchApprove}
          disabled={isProcessing}
          title={isProcessing ? 'Processando lote…' : undefined}
          data-testid="batch-approve-btn"
          className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition-colors shadow-md shadow-emerald-600/20 disabled:opacity-50"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Processando lote...
            </>
          ) : (
            <>
              <CheckCheck className="w-4 h-4" />
              Aprovar Selecionadas
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleBatchApproveWithoutAdvancing}
          disabled={isProcessing}
          data-testid="batch-approve-without-advancing-btn"
          className="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-600/40 font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          title={
            isProcessing
              ? 'Processando lote…'
              : 'Adiciona tag cr-front-end-ok no ClickUp mantendo o status em Code Review e sem aprovar no GitLab'
          }
        >
          {isProcessing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <>
              <CheckCheck className="w-4 h-4 text-emerald-400" />
              Aprovar (Sem Avançar)
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onClearSelection}
          disabled={isProcessing}
          className="p-1.5 rounded-full text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          title="Limpar seleção"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
