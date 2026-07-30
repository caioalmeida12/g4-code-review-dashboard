import React from 'react';
import { useTaskMRs } from '../../hooks/entities/useMRs';
import { useTaskUrlParams } from '../../hooks/useTaskUrlParams';
import { GitPullRequest, GitBranch, CheckCircle2, Clock, XCircle, ExternalLink, FileCode } from 'lucide-react';

interface MRListProps {
  taskId: string;
}

export const MRList: React.FC<MRListProps> = ({ taskId }) => {
  const { mrs, isLoading, isError } = useTaskMRs(taskId);
  const { mrId, setMrId } = useTaskUrlParams();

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
        return (
          <div
            key={mr.id}
            onClick={() => setMrId(currentIidStr)}
            className={`p-3 rounded-lg border cursor-pointer transition-all ${
              isSelected
                ? 'bg-blue-950/60 border-blue-500 shadow-md shadow-blue-500/20 ring-1 ring-blue-500/50'
                : 'bg-slate-900 border-slate-800 hover:border-slate-700 hover:bg-slate-800/60'
            }`}
            data-testid={`mr-item-${currentIid}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitPullRequest className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="font-semibold text-xs text-slate-100">{mr.title}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMrId(currentIidStr);
                  }}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded transition-colors ${
                    isSelected
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-blue-400 hover:bg-slate-700 hover:text-blue-300'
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
                  className="text-slate-400 hover:text-blue-400 transition-colors p-1"
                  title="Abrir no GitLab (guia externa)"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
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
                  className="flex items-center gap-1.5 cursor-pointer bg-slate-950/40 px-2 py-0.5 rounded border border-slate-800 hover:border-slate-700 transition-colors"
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
