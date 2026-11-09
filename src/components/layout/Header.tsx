import React from 'react';
import {
  GitPullRequest,
  RefreshCw,
  ShieldCheck,
  Loader2,
  Zap,
  LayoutDashboard,
} from 'lucide-react';
import { AppNav } from './AppNav';
import type { AppPage } from '../../hooks/useAppPage';

interface HeaderProps {
  taskCount: number;
  isFetching?: boolean;
  onRefresh: () => void;
  onOpenFlushModal?: () => void;
  page?: AppPage;
  onChangePage?: (page: AppPage) => void;
}

export const Header: React.FC<HeaderProps> = ({
  taskCount,
  isFetching = false,
  onRefresh,
  onOpenFlushModal,
  page = 'review',
  onChangePage,
}) => {
  return (
    <header className="relative bg-slate-950 border-b border-slate-800 px-6 py-3 flex items-center justify-between shadow-md overflow-hidden">
      {/* Top Loading Progress Line */}
      {isFetching && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600 animate-pulse" />
      )}

      <div className="flex items-center gap-3">
        <div className="p-2 bg-blue-600/20 border border-blue-500/30 rounded-lg text-blue-400">
          <GitPullRequest className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-slate-100 tracking-tight">
              Code Review Dashboard
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-blue-950 text-blue-400 border border-blue-800 font-semibold">
              CR WEB v1.0
            </span>
            {isFetching && (
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-500/10 text-blue-300 border border-blue-500/20 animate-pulse">
                <Loader2 className="w-3 h-3 animate-spin" />
                Sincronizando...
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Painel unificado para revisão de MRs do GitLab e gestão do ClickUp
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {onChangePage ? <AppNav page={page} onChange={onChangePage} /> : null}

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>
            Tarefas visíveis:{' '}
            <strong className="text-slate-200 font-semibold">{taskCount}</strong>
          </span>
        </div>

        {onChangePage && page !== 'activity' ? (
          <button
            type="button"
            onClick={() => onChangePage('activity')}
            className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white transition-all flex items-center gap-1.5 text-xs font-semibold shadow-md shadow-violet-600/20"
            title="Abrir dashboard e histórico de atividade (GCH)"
            data-testid="goto-activity-dashboard-btn"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </button>
        ) : null}

        {onOpenFlushModal && (
          <button
            type="button"
            onClick={onOpenFlushModal}
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white transition-all flex items-center gap-1.5 text-xs font-semibold shadow-md shadow-amber-600/20"
            title="Executar Flush em lote: checa pipelines, dispara pendentes e avança aprovadas para QA"
            data-testid="flush-btn"
          >
            <Zap className="w-3.5 h-3.5 fill-white text-white" />
            <span>Flush Pipelines</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={isFetching}
          className={`p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition-all flex items-center gap-1.5 text-xs font-medium ${
            isFetching ? 'opacity-70 cursor-not-allowed' : ''
          }`}
          title="Recarregar dados do ClickUp e GitLab"
          data-testid="refresh-btn"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${isFetching ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">
            {isFetching ? 'Atualizando...' : 'Atualizar'}
          </span>
        </button>
      </div>
    </header>
  );
};
