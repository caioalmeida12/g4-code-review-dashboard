import React from 'react';
import { useTaskMRs } from '../../hooks/entities/useMRs';
import { useReturnToCorrectionForConflict } from '../../hooks/entities/useCRActions';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { getMRProjectName, isFrontendMR } from '../../utils/mrUtils';
import { GitPullRequest, GitBranch, CheckCircle2, Clock, XCircle, ExternalLink, FileCode, AlertTriangle, RotateCcw } from 'lucide-react';

interface MRListProps {
  taskId: string;
}

export const MRList: React.FC<MRListProps> = ({ taskId }) => {
  const { mrs, isLoading, isError } = useTaskMRs(taskId);
  const { mrId, setMrId } = useTaskUrlParams();
  const returnToCorrectionMutation = useReturnToCorrectionForConflict();

  if (isLoading) {
    return (
      <div className="p-4 text-xs text-slate-400 flex items-center gap-2">
        <Clock className="w-4 h-4 animate-spin text-blue-400" />
        <span>Buscando Merge Requests...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-4 text-xs text-rose-400">
        Erro ao carregar Merge Requests do GitLab.
      </div>
    );
  }

  if (mrs.length === 0) {
    return (
      <div className="p-4 text-xs text-slate-500 italic">
        Nenhum Merge Request vinculado a esta tarefa.
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="mr-list">
      {mrs.map((mr) => {
        const currentIid = mr.iid ?? mr.id;
        const currentIidStr = String(currentIid);
        const isSelected = Boolean(mrId) && mrId !== 'undefined' && mrId === currentIidStr;
        const projectName = getMRProjectName(mr);
        const isFrontend = isFrontendMR(mr);
        const hasConflict = Boolean(mr.has_conflicts) || mr.merge_status === 'cannot_be_merged' || mr.detailed_merge_status === 'conflict';

        return (
          <div
            key={mr.id}
            onClick={() => setMrId(currentIidStr)}
            className={`p-3 rounded-lg border cursor-pointer transition-all ${
              isSelected
                ? isFrontend
                  ? 'bg-blue-950/60 border-blue-500 shadow-md shadow-blue-500/20 ring-1 ring-blue-500/50'
                  : 'bg-purple-950/70 border-purple-500 shadow-md shadow-purple-500/25 ring-1 ring-purple-500/50'
                : hasConflict
                ? 'bg-rose-950/20 border-rose-900/60 hover:border-rose-700 hover:bg-rose-950/40 shadow-sm'
                : isFrontend
                ? 'bg-slate-900 border-slate-800 hover:border-slate-700 hover:bg-slate-800/60'
                : 'bg-purple-950/30 border-purple-800/60 hover:border-purple-600/80 hover:bg-purple-950/50 shadow-sm'
            }`}
            data-testid={`mr-item-${currentIid}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitPullRequest
                  className={`w-4 h-4 shrink-0 ${hasConflict ? 'text-rose-400' : isFrontend ? 'text-blue-400' : 'text-purple-400'}`}
                />
                <span className="font-semibold text-xs text-slate-100">{mr.title}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {hasConflict && (
                  <button
                    type="button"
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
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-600 text-white transition-colors shadow-sm disabled:opacity-50"
                    title="Retornar para correção enviando mensagem explicativa de conflito"
                    data-testid={`mr-return-conflict-btn-${currentIid}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{returnToCorrectionMutation.isPending ? 'Enviando...' : 'Retornar (Conflito)'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMrId(currentIidStr);
                  }}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded transition-colors ${
                    isSelected
                      ? isFrontend
                        ? 'bg-blue-600 text-white'
                        : 'bg-purple-600 text-white'
                      : isFrontend
                      ? 'bg-slate-800 text-blue-400 hover:bg-slate-700 hover:text-blue-300'
                      : 'bg-purple-950/80 text-purple-300 border border-purple-800/60 hover:bg-purple-900 hover:text-white'
                  }`}
                  data-testid={`view-diff-btn-${currentIid}`}
                >
                  <FileCode className="w-3 h-3" />
                  <span>{isSelected ? 'Exibindo Diff' : 'Ver Diffs'}</span>
                </button>
                <a
                  href={mr.web_url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className={`transition-colors p-1 ${
                    isFrontend ? 'text-slate-400 hover:text-blue-400' : 'text-purple-400/80 hover:text-purple-300'
                  }`}
                  title="Abrir no GitLab (guia externa)"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-400">
              {/* Conflict Badge */}
              {hasConflict && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950/90 text-rose-300 border border-rose-700/80 uppercase tracking-wider animate-pulse"
                  data-testid={`mr-conflict-badge-${currentIid}`}
                  title="O Merge Request possui conflitos de merge com a branch de destino"
                >
                  <AlertTriangle className="w-3 h-3 text-rose-400" /> Conflito de Merge
                </span>
              )}

              {/* Repo / Project Badge */}
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-medium border ${
                  isFrontend
                    ? 'bg-blue-950 text-blue-300 border-blue-800/60'
                    : 'bg-purple-950 text-purple-300 border-purple-700/60'
                }`}
                data-testid={`mr-project-badge-${currentIid}`}
                title={`Projeto: ${projectName}`}
              >
                Projeto: {projectName}
              </span>

              {/* Type Badge (Front-End / Back-End) */}
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border uppercase tracking-wider ${
                  isFrontend
                    ? 'bg-blue-950/90 text-blue-300 border-blue-800/80'
                    : 'bg-purple-950/90 text-purple-300 border-purple-700/80'
                }`}
                data-testid={`mr-type-badge-${currentIid}`}
              >
                {isFrontend ? 'Front-End' : 'Back-End'}
              </span>

              <div className="flex items-center gap-1">
                <GitBranch className="w-3 h-3 text-slate-500" />
                <span className="font-mono text-slate-300">{mr.source_branch}</span>
                <span>→</span>
                <span className="font-mono text-slate-400">{mr.target_branch}</span>
              </div>

              {mr.diff_stats && (
                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  <span className="text-emerald-400">+{mr.diff_stats.additions}</span>
                  <span className="text-rose-400">-{mr.diff_stats.deletions}</span>
                  <span className="text-slate-500">({mr.diff_stats.files_changed} arquivos)</span>
                </div>
              )}

              {mr.pipeline && (
                <div
                  className={`flex items-center gap-1.5 cursor-pointer px-2 py-0.5 rounded border transition-colors ${
                    isFrontend
                      ? 'bg-slate-950/40 border-slate-800 hover:border-slate-700'
                      : 'bg-purple-950/40 border-purple-900/60 hover:border-purple-700/80'
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMrId(currentIidStr);
                  }}
                  title="Clique para abrir detalhes do MR e da Pipeline"
                  data-testid={`mr-pipeline-status-${currentIid}`}
                >
                  {mr.pipeline.status === 'success' && (
                    <span className="flex items-center gap-1 text-emerald-400 font-medium text-[11px]">
                      <CheckCircle2 className="w-3 h-3" /> Pipeline OK
                    </span>
                  )}
                  {mr.pipeline.status === 'running' && (
                    <span className="flex items-center gap-1 text-amber-400 font-medium text-[11px]">
                      <Clock className="w-3 h-3 animate-spin" /> Em execução
                    </span>
                  )}
                  {mr.pipeline.status === 'failed' && (
                    <span className="flex items-center gap-1 text-rose-400 font-medium text-[11px]">
                      <XCircle className="w-3 h-3" /> Pipeline falhou
                    </span>
                  )}

                  {mr.pipeline.jobs && mr.pipeline.jobs.length > 0 && (
                    <div className="flex items-center gap-1 ml-1 border-l border-slate-800 pl-1.5">
                      {mr.pipeline.jobs.slice(0, 4).map((j) => (
                        <span
                          key={j.id}
                          className={`w-2 h-2 rounded-full ${
                            j.status === 'success'
                              ? 'bg-emerald-400'
                              : j.status === 'failed'
                              ? 'bg-rose-400'
                              : j.status === 'running'
                              ? 'bg-amber-400 animate-ping'
                              : 'bg-slate-600'
                          }`}
                          title={`${j.stage}: ${j.name} (${j.status})`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

