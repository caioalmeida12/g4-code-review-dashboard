import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMRPipeline } from '../../hooks/entities/useMRs';
import {
  useReturnToCorrectionForPipeline,
  useRetryMRPipeline,
} from '../../hooks/entities/useCRActions';
import type { PipelineJob, PipelineStatus } from '../../types/mr';
import {
  buildPipelineReturnPayload,
  classifyPipelineHealth,
  isNonBlockingPipelineJob,
  type JobTraceDiagnosis,
} from '../../utils/pipelineJobPolicy';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Slash,
  AlertTriangle,
  PlayCircle,
  ExternalLink,
  RotateCw,
  GitBranch,
  GitCommit,
  User,
  Activity,
  Layers,
  RotateCcw,
  Loader2,
} from 'lucide-react';

interface PipelineViewerProps {
  mrIid: number;
  projectPath?: string;
  taskId?: string;
}

export const PipelineViewer: React.FC<PipelineViewerProps> = ({ mrIid, projectPath, taskId }) => {
  const { pipeline, isLoading, isError, refetch } = useMRPipeline(mrIid, projectPath);
  const returnToCorrectionMutation = useReturnToCorrectionForPipeline();
  const retryPipelineMutation = useRetryMRPipeline();
  const [returnSuccessMsg, setReturnSuccessMsg] = useState<string | null>(null);
  const [retryMsg, setRetryMsg] = useState<string | null>(null);

  const firstRealFailedJob = (pipeline?.jobs || []).find(
    (j) => j.status === 'failed' && !isNonBlockingPipelineJob(j.name),
  );

  const { data: traceDiagnosis } = useQuery<JobTraceDiagnosis>({
    queryKey: ['gitlab-job-trace', firstRealFailedJob?.id, projectPath || ''],
    enabled: Boolean(pipeline?.status === 'failed' && firstRealFailedJob?.id),
    staleTime: 1000 * 60 * 5,
    retry: false,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (projectPath) params.set('projectPath', projectPath);
      if (firstRealFailedJob?.name) params.set('jobName', firstRealFailedJob.name);
      const res = await fetch(`/api/gitlab/jobs/${firstRealFailedJob!.id}/trace?${params.toString()}`);
      if (!res.ok) return { isInfraError: false };
      return res.json();
    },
  });

  const returnPayload = buildPipelineReturnPayload(projectPath);

  const handleRetryPipeline = async () => {
    try {
      await retryPipelineMutation.mutateAsync({ mrIid, projectPath });
      setRetryMsg('Nova execução da pipeline solicitada no GitLab.');
      setTimeout(() => setRetryMsg(null), 5000);
      void refetch();
    } catch (_) {}
  };

  const handleReturnToCorrection = async () => {
    if (!taskId) return;
    try {
      await returnToCorrectionMutation.mutateAsync({
        taskId,
        projectPath,
        comment: returnPayload.comment,
        tag: returnPayload.tag,
      });
      setReturnSuccessMsg(
        `Tarefa enviada para Correção no ClickUp com mensagem "${returnPayload.comment}"!`,
      );
      setTimeout(() => setReturnSuccessMsg(null), 5000);
    } catch (_) {}
  };

  if (isLoading || (!pipeline && !isError)) {
    return (
      <div
        className="h-full flex flex-col items-center justify-center p-8 text-muted-foreground gap-3"
        data-testid="pipeline-loading"
      >
        <Clock className="w-8 h-8 animate-spin text-primary" />
        <span className="text-xs font-medium">Carregando informações da Pipeline do MR #{mrIid}...</span>
      </div>
    );
  }

  if (isError || !pipeline) {
    return (
      <div
        className="h-full flex flex-col items-center justify-center p-8 text-center bg-card border rounded-lg text-rose-400 gap-3"
        data-testid="pipeline-error"
      >
        <XCircle className="w-8 h-8 text-rose-500" />
        <div>
          <p className="text-sm font-semibold">Falha ao carregar a Pipeline do MR #{mrIid}</p>
          <p className="text-xs text-muted-foreground mt-1">
            Não foi possível recuperar o estado dos estágios e jobs do GitLab.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-muted hover:bg-accent text-foreground rounded border transition-colors"
        >
          <RotateCw className="w-3.5 h-3.5" /> Tentar Novamente
        </button>
      </div>
    );
  }

  // Ordenação dos jobs em ordem cronológica (do primeiro ao último por ID)
  const sortedJobs = [...(pipeline.jobs || [])].sort((a, b) => a.id - b.id);

  // Agrupamento dos jobs por estágios (stages) na ordem de execução
  const stagesMap: Record<string, PipelineJob[]> = {};
  const stageOrder: string[] = [];

  sortedJobs.forEach((job) => {
    const stageName = job.stage || 'other';
    if (!stagesMap[stageName]) {
      stagesMap[stageName] = [];
      stageOrder.push(stageName);
    }
    stagesMap[stageName].push(job);
  });

  const failedJobs = (pipeline.jobs || []).filter((j) => j.status === 'failed');
  const warningJobs = failedJobs.filter((job) => isNonBlockingPipelineJob(job.name));
  const realFailedJobs = failedJobs.filter((job) => !isNonBlockingPipelineJob(job.name));
  const pipelineHealth = classifyPipelineHealth(pipeline.status, pipeline.jobs);
  const runningJobs = (pipeline.jobs || []).filter((j) => j.status === 'running');
  const successJobs = (pipeline.jobs || []).filter((j) => j.status === 'success');
  const totalJobs = (pipeline.jobs || []).length;

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return null;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const getStatusBadge = (status: PipelineStatus) => {
    switch (status) {
      case 'success':
        return {
          bg: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          label: 'Passou',
        };
      case 'failed':
        return {
          bg: 'bg-destructive text-destructive-foreground border-destructive',
          icon: <XCircle className="w-4 h-4 text-destructive-foreground" />,
          label: 'Falhou',
        };
      case 'running':
        return {
          bg: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-700/60',
          icon: <Clock className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400" />,
          label: 'Em execução',
        };
      case 'canceled':
      case 'skipped':
        return {
          bg: 'bg-muted text-muted-foreground border-border',
          icon: <Slash className="w-4 h-4 text-muted-foreground" />,
          label: status === 'canceled' ? 'Cancelada' : 'Ignorada',
        };
      case 'manual':
        return {
          bg: 'bg-primary/10 text-primary border-primary/30',
          icon: <PlayCircle className="w-4 h-4 text-primary" />,
          label: 'Manual',
        };
      default:
        return {
          bg: 'bg-muted text-foreground border-border',
          icon: <Activity className="w-4 h-4 text-muted-foreground" />,
          label: status,
        };
    }
  };

  const globalBadge =
    pipelineHealth === 'warning'
      ? {
          bg: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700/60',
          icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
          label: 'Aviso',
        }
      : getStatusBadge(pipeline.status);

  return (
    <div
      className="h-full flex flex-col bg-card border rounded-lg overflow-hidden"
      data-testid="pipeline-viewer"
    >
      {/* Header Bar */}
      <div className="p-4 border-b border bg-muted/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border ${globalBadge.bg}`}
            data-testid="pipeline-global-status"
          >
            {globalBadge.icon}
            <span>{globalBadge.label}</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-foreground">
            <span className="text-muted-foreground">Pipeline</span>
            <span className="font-bold text-primary">#{pipeline.id}</span>
          </div>

          {pipeline.ref && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/80 px-2 py-0.5 rounded border/60 font-mono">
              <GitBranch className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{pipeline.ref}</span>
            </div>
          )}

          {pipeline.sha && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground bg-muted/80 px-2 py-0.5 rounded border/60 font-mono">
              <GitCommit className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{pipeline.sha.slice(0, 8)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {pipeline.user && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mr-2">
              <User className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{pipeline.user.name || pipeline.user.username}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 text-xs text-foreground hover:text-foreground bg-muted hover:bg-accent px-2.5 py-1 rounded-md border transition-colors"
            title="Atualizar dados da Pipeline"
            data-testid="refresh-pipeline-btn"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>

          {pipeline.web_url && (
            <a
              href={pipeline.web_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-foreground hover:text-foreground bg-muted hover:bg-accent px-2.5 py-1 rounded-md border transition-colors"
            >
              <span>Abrir no GitLab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Failure Warning Banner */}
      {pipelineHealth === 'warning' && warningJobs.length > 0 && (
        <div
          className="bg-amber-50 border-b border-amber-200 text-amber-950 dark:bg-amber-950/50 dark:border-amber-900/70 dark:text-amber-100 p-3 px-4 flex items-center gap-2 text-xs"
          data-testid="pipeline-warning-banner"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            <strong>Aviso:</strong> {warningJobs.map((job) => job.name).join(', ')} não bloqueia o CR e não devolve a tarefa.
          </span>
        </div>
      )}

      {pipeline.status === 'failed' && realFailedJobs.length > 0 && traceDiagnosis?.isInfraError ? (
        <div
          className="bg-amber-50 border-b border-amber-200 text-amber-950 dark:bg-amber-950/50 dark:border-amber-800/70 dark:text-amber-100 p-3 px-4 space-y-2 text-xs"
          data-testid="pipeline-infra-banner"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold">
                  Provável falha de infra/CI ({traceDiagnosis.label || 'Runner'}) — não parece ser erro do dev
                </p>
                <p className="text-amber-900/90 dark:text-amber-200/90 mt-0.5">
                  {traceDiagnosis.summary}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRetryPipeline}
                disabled={retryPipelineMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary hover:bg-primary/90 text-primary-foreground rounded text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap"
                data-testid="pipeline-retry-infra-btn"
              >
                {retryPipelineMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCw className="w-3.5 h-3.5" />
                )}
                <span>Reexecutar pipeline</span>
              </button>

              {taskId && (
                <button
                  type="button"
                  onClick={handleReturnToCorrection}
                  disabled={returnToCorrectionMutation.isPending}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-background hover:bg-muted text-foreground border rounded text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
                  title="A falha parece ser de infra/CI; use apenas se confirmar que o dev precisa agir"
                  data-testid="pipeline-return-to-correction-btn"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retornar mesmo assim</span>
                </button>
              )}
            </div>
          </div>

          {traceDiagnosis.snippet && (
            <pre
              className="rounded border border-amber-200/80 dark:border-amber-800/60 bg-background/80 p-2 text-[11px] font-mono text-foreground/90 whitespace-pre-wrap break-all overflow-x-auto"
              data-testid="pipeline-infra-snippet"
            >
              {traceDiagnosis.snippet}
            </pre>
          )}
        </div>
      ) : pipeline.status === 'failed' && realFailedJobs.length > 0 ? (
        <div className="bg-rose-50 border-b border-rose-200 text-rose-950 dark:bg-rose-950/50 dark:border-rose-900/70 dark:text-rose-100 p-3 px-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
            <span>
              <strong>Atenção:</strong> A pipeline falhou em {realFailedJobs.length} {realFailedJobs.length === 1 ? 'job' : 'jobs'}:{' '}
              <strong className="underline">{realFailedJobs.map((j) => j.name).join(', ')}</strong>
            </span>
          </div>

          {taskId && (
            <button
              type="button"
              onClick={handleReturnToCorrection}
              disabled={returnToCorrectionMutation.isPending}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-destructive hover:bg-destructive/90 text-destructive-foreground rounded text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              data-testid="pipeline-return-to-correction-btn"
            >
              {returnToCorrectionMutation.isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Enviando para Correção...</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retornar para Correção (&quot;{returnPayload.comment}&quot;)</span>
                </>
              )}
            </button>
          )}
        </div>
      ) : null}

      {retryMsg && (
        <div className="bg-emerald-50 border-b border-emerald-200 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800/80 dark:text-emerald-200 p-2.5 px-4 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{retryMsg}</span>
        </div>
      )}

      {returnSuccessMsg && (
        <div className="bg-emerald-50 border-b border-emerald-200 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800/80 dark:text-emerald-200 p-2.5 px-4 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{returnSuccessMsg}</span>
        </div>
      )}

      {/* Pipeline Summary Bar */}
      <div className="px-4 py-2 bg-muted/20 border-b border/60 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1 text-foreground font-medium">
            <Layers className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Estágios: {stageOrder.length}</span>
          </span>
          <span>Jobs Totais: <strong className="text-foreground">{totalJobs}</strong></span>
          <span className="text-emerald-700 dark:text-emerald-400 font-medium">Passou: {successJobs.length}</span>
          {realFailedJobs.length > 0 && <span className="text-destructive font-semibold">Falhou: {realFailedJobs.length}</span>}
          {warningJobs.length > 0 && <span className="text-amber-700 dark:text-amber-400 font-semibold">Aviso: {warningJobs.length}</span>}
          {runningJobs.length > 0 && <span className="text-sky-700 dark:text-sky-400 font-medium">Em execução: {runningJobs.length}</span>}
        </div>

        {pipeline.duration && (
          <div className="flex items-center gap-1.5 text-muted-foreground font-mono">
            <Clock className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Duração total: <strong>{formatDuration(pipeline.duration)}</strong></span>
          </div>
        )}
      </div>

      {/* Pipeline Stage Flow Graph Area */}
      <div className="flex-1 overflow-x-auto overflow-y-auto p-5 bg-muted/40">
        {stageOrder.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground italic">
            Nenhum job registrado para esta pipeline.
          </div>
        ) : (
          <div className="flex items-start gap-4 min-w-max pb-2">
            {stageOrder.map((stageName, idx) => {
              const jobs = stagesMap[stageName];
              const isLastStage = idx === stageOrder.length - 1;
              const hasFailedJob = jobs.some(
                (j) => j.status === 'failed' && !isNonBlockingPipelineJob(j.name),
              );
              const hasWarningJob = jobs.some(
                (j) => j.status === 'failed' && isNonBlockingPipelineJob(j.name),
              );
              const hasRunningJob = jobs.some((j) => j.status === 'running');
              const allSuccess = jobs.every((j) => j.status === 'success');

              return (
                <React.Fragment key={stageName}>
                  {/* Stage Column Card */}
                  <div
                    className={`w-64 shrink-0 rounded-lg border bg-card/90 shadow-sm overflow-hidden transition-colors duration-150 ease ${
                      hasFailedJob
                        ? 'border-rose-300 dark:border-rose-800/80'
                        : hasWarningJob
                        ? 'border-amber-300 dark:border-amber-700/80'
                        : hasRunningJob
                        ? 'border-sky-300 dark:border-sky-800/80'
                        : allSuccess
                        ? 'border-emerald-200 dark:border-emerald-800/50'
                        : 'border'
                    }`}
                    data-testid={`stage-card-${stageName}`}
                  >
                    {/* Stage Header */}
                    <div className="p-3 bg-muted/60 border-b border/80 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-foreground capitalize tracking-wide">
                          {stageName}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                          {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
                        </span>
                      </div>

                      {hasFailedJob ? (
                        <span title="Estágio com falha">
                          <XCircle className="w-4 h-4 text-destructive" />
                        </span>
                      ) : hasWarningJob ? (
                        <span title="Aviso — não devolve a tarefa">
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </span>
                      ) : hasRunningJob ? (
                        <span title="Estágio em execução">
                          <Clock className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400" />
                        </span>
                      ) : allSuccess ? (
                        <span title="Estágio concluído">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        </span>
                      ) : null}
                    </div>

                    {/* Jobs List */}
                    <div className="p-2 space-y-2">
                      {jobs.map((job) => {
                        const warningJob = job.status === 'failed' && isNonBlockingPipelineJob(job.name);
                        const jobIcon = warningJob ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        ) : job.status === 'failed' ? (
                          <XCircle className="w-4 h-4 text-destructive" />
                        ) : (
                          getStatusBadge(job.status).icon
                        );
                        const durationText = formatDuration(job.duration);

                        return (
                          <div
                            key={job.id}
                            className={`p-2.5 rounded-md border transition-colors duration-150 ease text-xs flex items-center justify-between gap-2 ${
                              warningJob
                                ? 'bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-950/40 dark:border-amber-800/70 dark:text-amber-100'
                                : job.status === 'failed'
                                ? 'bg-rose-50 border-rose-200 text-rose-950 dark:bg-rose-950/40 dark:border-rose-800/70 dark:text-rose-100'
                                : job.status === 'running'
                                ? 'bg-sky-50 border-sky-200 text-sky-950 dark:bg-sky-950/40 dark:border-sky-800/70 dark:text-sky-100'
                                : job.status === 'success'
                                ? 'bg-muted/40 border/80 text-foreground hover:border'
                                : 'bg-muted/20 border/40 text-muted-foreground'
                            }`}
                            data-testid={`job-item-${job.id}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="shrink-0">{jobIcon}</span>
                              <span className="font-mono font-medium truncate text-[11px]" title={job.name}>
                                {job.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {durationText && (
                                <span className="text-[10px] font-mono text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded border/60">
                                  {durationText}
                                </span>
                              )}
                              {job.web_url && (
                                <a
                                  href={job.web_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                                  title="Ver log do Job no GitLab"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Visual Arrow Connector between stages */}
                  {!isLastStage && (
                    <div className="self-center flex items-center justify-center text-muted-foreground/50 py-8 px-1">
                      <div className="w-6 h-0.5 bg-muted relative flex items-center justify-end">
                        <div className="w-0 h-0 border-y-4 border-y-transparent border-l-[6px] border-l-muted-foreground"></div>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
