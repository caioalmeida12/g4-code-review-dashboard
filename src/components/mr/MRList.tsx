import React from 'react';
import { useTaskMRs } from '../../hooks/entities/useMRs';
import { useReturnToCorrectionForConflict } from '../../hooks/entities/useCRActions';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { getMRProjectName, isFrontendMR } from '../../utils/mrUtils';
import {
  GitPullRequest,
  GitBranch,
  Clock,
  ExternalLink,
  FileCode,
  AlertTriangle,
  RotateCcw,
  User,
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { classifyPipelineHealth, isNonBlockingPipelineJob } from '../../utils/pipelineJobPolicy';

interface MRListProps {
  taskId: string;
}

export const MRList: React.FC<MRListProps> = ({ taskId }) => {
  const { mrs, isLoading, isError } = useTaskMRs(taskId);
  const { mrId, setMrId } = useTaskUrlParams();
  const returnToCorrectionMutation = useReturnToCorrectionForConflict();

  if (isLoading) {
    return (
      <div className="p-4 text-xs text-muted-foreground flex items-center gap-2">
        <Clock className="w-4 h-4 animate-spin" />
        <span>Buscando Merge Requests...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-4 text-xs text-destructive">Erro ao carregar Merge Requests do GitLab.</div>
    );
  }

  if (mrs.length === 0) {
    return (
      <div className="p-4 text-xs text-muted-foreground italic">
        Nenhum Merge Request vinculado a esta tarefa.
      </div>
    );
  }

  return (
    <div className="space-y-2" data-testid="mr-list">
      {mrs.map((mr) => {
        const currentIid = mr.iid ?? mr.id;
        const currentIidStr = String(currentIid);
        const isSelected = Boolean(mrId) && mrId !== 'undefined' && mrId === currentIidStr;
        const projectName = getMRProjectName(mr);
        const isFrontend = isFrontendMR(mr);
        const hasConflict =
          Boolean(mr.has_conflicts) ||
          mr.merge_status === 'cannot_be_merged' ||
          mr.detailed_merge_status === 'conflict';
        const authorLabel = mr.author?.name || mr.author?.username;

        return (
          <div
            key={mr.id}
            onClick={() => setMrId(currentIidStr)}
            className={cn(
              'p-3.5 rounded-lg border bg-card cursor-pointer transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.99]',
              isSelected ? 'ring-1 ring-border bg-accent/40' : 'hover:bg-accent/30',
              hasConflict && !isSelected && 'border-status-fix/40',
            )}
            data-testid={`mr-item-${currentIid}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <GitPullRequest
                  className={cn(
                    'w-4 h-4 shrink-0',
                    hasConflict ? 'text-destructive' : 'text-muted-foreground',
                  )}
                />
                <span className="font-medium text-[13px] leading-snug text-foreground line-clamp-2">
                  {mr.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {hasConflict && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      returnToCorrectionMutation.mutate({
                        taskId,
                        mrIid: currentIid,
                        mrTitle: mr.title,
                        targetBranch: mr.target_branch,
                      });
                    }}
                    disabled={returnToCorrectionMutation.isPending}
                    title="Retornar para correção enviando mensagem explicativa de conflito"
                    data-testid={`mr-return-conflict-btn-${currentIid}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    {returnToCorrectionMutation.isPending ? 'Enviando...' : 'Retornar (Conflito)'}
                  </Button>
                )}
                <Button
                  type="button"
                  variant={isSelected ? 'secondary' : 'default'}
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMrId(currentIidStr);
                  }}
                  data-testid={`view-diff-btn-${currentIid}`}
                >
                  <FileCode className="w-3 h-3" />
                  {isSelected ? 'Exibindo Diff' : 'Ver Diffs'}
                </Button>
                <a
                  href={mr.web_url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-muted-foreground hover:text-foreground transition-colors p-1"
                  title="Abrir no GitLab (guia externa)"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {hasConflict && (
                <Badge
                  variant="destructive"
                  className="text-[10px]"
                  data-testid={`mr-conflict-badge-${currentIid}`}
                >
                  <AlertTriangle className="w-3 h-3" />
                  Conflito de Merge
                </Badge>
              )}

              <Badge
                variant="outline"
                className="text-[10px] font-mono"
                data-testid={`mr-project-badge-${currentIid}`}
                title={`Projeto: ${projectName}`}
              >
                Projeto: {projectName}
              </Badge>

              <Badge variant="secondary" className="text-[10px] font-mono" data-testid={`mr-type-badge-${currentIid}`}>
                {isFrontend ? 'Front-End' : 'Back-End'}
              </Badge>

              {authorLabel && (
                <span className="inline-flex items-center gap-1">
                  <User className="w-3 h-3" />
                  {authorLabel}
                </span>
              )}

              <div className="flex items-center gap-1">
                <GitBranch className="w-3 h-3" />
                <span className="font-mono text-foreground">{mr.source_branch}</span>
                <span>→</span>
                <span className="font-mono">{mr.target_branch}</span>
              </div>

              {mr.diff_stats && (
                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  <span className="text-status-approved">
                    +{mr.diff_stats.additions}
                  </span>
                  <span className="text-destructive">-{mr.diff_stats.deletions}</span>
                  <span>({mr.diff_stats.files_changed} arquivos)</span>
                </div>
              )}

              {mr.pipeline && (
                <button
                  type="button"
                  className="flex items-center gap-1.5 cursor-pointer px-2 py-0.5 rounded-md border-border bg-muted/30 hover:bg-muted/50 transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMrId(currentIidStr);
                  }}
                  title="Clique para abrir detalhes do MR e da Pipeline"
                  data-testid={`mr-pipeline-status-${currentIid}`}
                >
                  {mr.pipeline.status === 'success' && (
                    <span className="flex items-center gap-1.5 text-status-approved font-medium text-[11px]">
                      <span className="size-1.5 rounded-full bg-status-approved" />
                      Pipeline OK
                    </span>
                  )}
                  {mr.pipeline.status === 'running' && (
                    <span className="flex items-center gap-1.5 text-status-progress font-medium text-[11px]">
                      <span className="size-1.5 rounded-full bg-status-progress" />
                      Em execução
                    </span>
                  )}
                  {mr.pipeline.status === 'failed' &&
                    classifyPipelineHealth(mr.pipeline.status, mr.pipeline.jobs) === 'warning' && (
                    <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium text-[11px]">
                      <span className="size-1.5 rounded-full bg-amber-500" />
                      Aviso
                    </span>
                  )}
                  {mr.pipeline.status === 'failed' &&
                    classifyPipelineHealth(mr.pipeline.status, mr.pipeline.jobs) !== 'warning' && (
                    <span className="flex items-center gap-1.5 text-status-fix font-medium text-[11px]">
                      <span className="size-1.5 rounded-full bg-status-fix" />
                      Pipeline falhou
                    </span>
                  )}

                  {mr.pipeline.jobs && mr.pipeline.jobs.length > 0 && (
                    <div className="flex items-center gap-1 ml-1 border-l border-border pl-1.5">
                      {mr.pipeline.jobs.slice(0, 4).map((j) => (
                        <span
                          key={j.id}
                          className={cn(
                            'w-2 h-2 rounded-full',
                            j.status === 'success' && 'bg-status-approved',
                            j.status === 'failed' && isNonBlockingPipelineJob(j.name) && 'bg-amber-500',
                            j.status === 'failed' && !isNonBlockingPipelineJob(j.name) && 'bg-status-fix',
                            j.status === 'running' && 'bg-status-progress animate-pulse',
                            j.status !== 'success' &&
                              j.status !== 'failed' &&
                              j.status !== 'running' &&
                              'bg-muted-foreground/50',
                          )}
                          title={`${j.stage}: ${j.name} (${j.status})`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};