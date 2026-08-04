import React, { useState } from 'react';
import { useTasks } from '../../hooks/entities/useTasks';
import { useApproveMR, useUpdateTaskStatus, useRetryMRPipeline } from '../../hooks/entities/useCRActions';
import { Zap, X, Loader2, CheckCircle2, Play, Layers, Clock, ShieldAlert } from 'lucide-react';

interface FlushModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export interface FlushLogEntry {
  taskId: string;
  customId?: string;
  taskName: string;
  type: 'advanced' | 'retried' | 'running' | 'skipped';
  message: string;
  details?: string;
}

export const FlushModal: React.FC<FlushModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { tasks } = useTasks({ status: 'code-review' });
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [logFilter, setLogFilter] = useState<'all' | 'advanced' | 'retried' | 'skipped'>('all');
  const [logs, setLogs] = useState<FlushLogEntry[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    advanced: 0,
    retried: 0,
    running: 0,
    skipped: 0,
  });

  const approveMRMutation = useApproveMR();
  const updateStatusMutation = useUpdateTaskStatus();
  const retryPipelineMutation = useRetryMRPipeline();

  if (!isOpen) return null;

  // Filtra tarefas elegíveis (tarefas em Code Review que possuem Front-end OK ou que estão em CR)
  const candidateTasks = tasks.filter((t) => {
    const statusLower = (t.status?.status || '').toLowerCase();
    return statusLower === 'code review' || statusLower === 'code-review';
  });

  const handleStartFlush = async () => {
    setIsProcessing(true);
    setIsFinished(false);
    setLogs([]);
    const newLogs: FlushLogEntry[] = [];
    let advancedCount = 0;
    let retriedCount = 0;
    let runningCount = 0;
    let skippedCount = 0;

    for (const task of candidateTasks) {
      const customId = task.custom_id || task.id;
      const hasBackEndOk = Boolean(
        task.has_back_ok ||
          task.tags?.some((t) => {
            const tagLower = t.name.toLowerCase().trim();
            return tagLower === 'cr-back-end-ok' || tagLower === 'cr-backend-ok' || tagLower === 'cr-back-ok';
          })
      );
      const isMixed = Boolean(
        task.is_mixed ||
          task.touches_backend ||
          task.tags?.some((t) => t.name.toLowerCase().includes('back'))
      );

      // Critério 1: Conflitos de Merge
      if (task.has_conflicts) {
        skippedCount++;
        newLogs.push({
          taskId: task.id,
          customId,
          taskName: task.name,
          type: 'skipped',
          message: 'Ignorada: Conflito de Merge detectado nos MRs.',
          details: 'Favor resolver os conflitos no GitLab antes de avançar esta tarefa.',
        });
        setLogs([...newLogs]);
        continue;
      }

      // Critério 2: Tarefa Mista aguardando aprovação de Back-end
      if (isMixed && !hasBackEndOk) {
        skippedCount++;
        newLogs.push({
          taskId: task.id,
          customId,
          taskName: task.name,
          type: 'skipped',
          message: 'Ignorada: Tarefa Mista aguardando aprovação do Back-end.',
          details: 'Necessária a tag cr-back-end-ok antes de mover para QA.',
        });
        setLogs([...newLogs]);
        continue;
      }

      // Busca dados dos MRs para checar pipelines
      try {
        const res = await fetch(`/api/gitlab/tasks/${task.id}/mrs`);
        if (!res.ok) throw new Error('Falha ao obter MRs da tarefa');
        const mrs: any[] = await res.json();

        if (!mrs || mrs.length === 0) {
          skippedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'skipped',
            message: 'Ignorada: Nenhum Merge Request encontrado.',
          });
          setLogs([...newLogs]);
          continue;
        }

        let taskRetried = false;
        let taskAdvanced = false;
        let taskRunning = false;

        for (const mr of mrs) {
          const mrIid = mr.iid;
          const pipelineStatus = mr.pipeline?.status || mr.pipeline_status;

          if (pipelineStatus === 'success') {
            // Pipeline OK -> Aprovar MR e Avançar para QA
            await approveMRMutation.mutateAsync({ mrIid });
            await updateStatusMutation.mutateAsync({ taskId: task.id, status: 'qa' });
            taskAdvanced = true;
          } else if (pipelineStatus === 'running' || pipelineStatus === 'pending') {
            taskRunning = true;
          } else {
            // Pipeline falhada, cancelada ou não rodou -> Acionar/Reiniciar Pipeline
            await retryPipelineMutation.mutateAsync({ mrIid, projectPath: mr.project_path });
            taskRetried = true;
          }
        }

        if (taskAdvanced) {
          advancedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'advanced',
            message: 'Aprovada e Movida para QA!',
            details: 'Pipeline passou com sucesso no GitLab. MR aprovado e status alterado para QA.',
          });
        } else if (taskRetried) {
          retriedCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'retried',
            message: 'Pipeline acionada/reiniciada no GitLab.',
            details: 'A pipeline não havia rodado ou falhou. Foi enviada requisição de execução/retry.',
          });
        } else if (taskRunning) {
          runningCount++;
          newLogs.push({
            taskId: task.id,
            customId,
            taskName: task.name,
            type: 'running',
            message: 'Pipeline em andamento.',
            details: 'Aguardando a conclusão da pipeline no GitLab.',
          });
        }
      } catch (err: any) {
        skippedCount++;
        newLogs.push({
          taskId: task.id,
          customId,
          taskName: task.name,
          type: 'skipped',
          message: `Erro ao processar: ${err?.message || 'Falha de comunicação'}`,
        });
      }

      setLogs([...newLogs]);
    }

    setStats({
      total: candidateTasks.length,
      advanced: advancedCount,
      retried: retriedCount,
      running: runningCount,
      skipped: skippedCount,
    });

    setIsProcessing(false);
    setIsFinished(true);
    onSuccess();
  };

  const filteredLogs = logs.filter((log) => {
    if (logFilter === 'all') return true;
    return log.type === logFilter;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200"
      data-testid="flush-modal"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-amber-500/20 border border-amber-500/40 rounded-lg text-amber-400">
              <Zap className="w-5 h-5 fill-amber-400/30" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                Processador de Flush (Pipelines & Liberação em Lote)
              </h2>
              <p className="text-[11px] text-slate-400">
                Verifica automaticamente tarefas 100%, dispara pipelines pendentes e move as concluídas para QA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Info Banner */}
          {!isProcessing && !isFinished && (
            <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-lg space-y-2 text-slate-300">
              <div className="flex items-center gap-2 font-semibold text-slate-200 text-xs">
                <Layers className="w-4 h-4 text-blue-400" />
                <span>Status Atual: {candidateTasks.length} tarefas encontradas em Code Review</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Ao iniciar o Flush, o sistema irá iterar sobre as tarefas em Code Review respeitando os seguintes critérios:
              </p>
              <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-1 font-sans">
                <li>
                  <strong className="text-emerald-400 font-mono">Pipeline OK (success)</strong>: Aprova o MR no GitLab e move a tarefa para QA/Homologação.
                </li>
                <li>
                  <strong className="text-amber-400 font-mono font-normal">Pipeline Não Rodou / Falhou</strong>: Envia sinal para acionar ou reiniciar a pipeline no GitLab.
                </li>
                <li>
                  <strong className="text-rose-400 font-mono font-normal">Conflito de Merge ou Falta de Back-end</strong>: Mantida em Code Review com registro da pendência.
                </li>
              </ul>
            </div>
          )}

          {/* Progress / Processing State */}
          {isProcessing && (
            <div className="p-4 bg-blue-950/40 border border-blue-800/80 rounded-lg flex items-center gap-3 text-blue-200 animate-pulse">
              <Loader2 className="w-5 h-5 text-blue-400 animate-spin shrink-0" />
              <div>
                <span className="font-semibold block text-blue-100 text-xs">Processando Flush nas tarefas…</span>
                Analizando status de pipelines, conflitos de merge e aprovações no GitLab e ClickUp.
              </div>
            </div>
          )}

          {/* Stats Summary Bar */}
          {(isProcessing || isFinished || logs.length > 0) && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 bg-emerald-950/50 border border-emerald-800/60 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-emerald-400 font-medium uppercase block">Movidas p/ QA</span>
                  <strong className="text-base text-emerald-200 font-bold">{stats.advanced}</strong>
                </div>
              </div>

              <div className="p-2.5 bg-amber-950/50 border border-amber-800/60 rounded-lg flex items-center gap-2">
                <Play className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-amber-400 font-medium uppercase block">Pipelines Disparadas</span>
                  <strong className="text-base text-amber-200 font-bold">{stats.retried}</strong>
                </div>
              </div>

              <div className="p-2.5 bg-blue-950/50 border border-blue-800/60 rounded-lg flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-blue-400 font-medium uppercase block">Em Execução</span>
                  <strong className="text-base text-blue-200 font-bold">{stats.running}</strong>
                </div>
              </div>

              <div className="p-2.5 bg-slate-800/60 border border-slate-700/60 rounded-lg flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-slate-400 font-medium uppercase block">Com Pendências</span>
                  <strong className="text-base text-slate-200 font-bold">{stats.skipped}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Log Section */}
          {logs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span className="font-semibold text-slate-300 text-xs">Histórico da Execução:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLogFilter('all')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'all' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Todos ({logs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('advanced')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'advanced' ? 'bg-emerald-800 text-emerald-200' : 'text-slate-400 hover:text-emerald-300'
                    }`}
                  >
                    QA ({stats.advanced})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('retried')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'retried' ? 'bg-amber-800 text-amber-200' : 'text-slate-400 hover:text-amber-300'
                    }`}
                  >
                    Disparadas ({stats.retried})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter('skipped')}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      logFilter === 'skipped' ? 'bg-slate-800 text-slate-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Pendentes ({stats.skipped})
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {filteredLogs.map((log, idx) => {
                  let badgeClass = 'bg-slate-800 text-slate-300 border-slate-700';
                  if (log.type === 'advanced') badgeClass = 'bg-emerald-950 text-emerald-300 border-emerald-800';
                  if (log.type === 'retried') badgeClass = 'bg-amber-950 text-amber-300 border-amber-800';
                  if (log.type === 'running') badgeClass = 'bg-blue-950 text-blue-300 border-blue-800';

                  return (
                    <div
                      key={idx}
                      className="p-2 bg-slate-950/60 border border-slate-800/80 rounded flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-blue-400 shrink-0">
                            {log.customId || log.taskId}
                          </span>
                          <span className="font-medium text-slate-200 truncate">{log.taskName}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{log.message}</p>
                        {log.details && (
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">{log.details}</p>
                        )}
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${badgeClass}`}>
                        {log.type === 'advanced' && 'Movida QA'}
                        {log.type === 'retried' && 'Pipeline Disparada'}
                        {log.type === 'running' && 'Em Andamento'}
                        {log.type === 'skipped' && 'Ignorada'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 font-mono">
            {candidateTasks.length} tarefas prontas para varredura
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors font-medium"
            >
              {isFinished ? 'Fechar' : 'Cancelar'}
            </button>

            <button
              type="button"
              onClick={handleStartFlush}
              disabled={isProcessing || candidateTasks.length === 0}
              data-testid="start-flush-btn"
              className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-2 transition-colors shadow-lg shadow-amber-600/20 disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Processando Flush...
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 fill-white" />
                  {isFinished ? 'Executar Novamente' : 'Iniciar Flush'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
