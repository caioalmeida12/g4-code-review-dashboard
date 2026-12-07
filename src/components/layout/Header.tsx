import React from 'react';
import { GitBranch, RefreshCw, Zap, Sun, Moon } from 'lucide-react';
import { AppNav } from './AppNav';
import type { AppPage } from '../../hooks/useAppPage';
import { Button } from '../ui/button';
import { useTheme } from '../../hooks/useTheme';

interface HeaderProps {
  taskCount?: number;
  isFetching?: boolean;
  onRefresh: () => void;
  onOpenFlushModal?: () => void;
  onOpenBranchMap?: () => void;
  page?: AppPage;
  onChangePage?: (page: AppPage) => void;
}

export const Header: React.FC<HeaderProps> = ({
  isFetching = false,
  onRefresh,
  onOpenFlushModal,
  onOpenBranchMap,
  page = 'review',
  onChangePage,
}) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="h-11 shrink-0 border-b border-t-[3px] border-t-rail bg-sidebar px-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        {onChangePage ? <AppNav page={page} onChange={onChangePage} /> : null}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onOpenBranchMap && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenBranchMap}
            data-testid="branch-map-btn"
            title="Consultar e editar o mapa de branches"
          >
            <GitBranch className="w-3.5 h-3.5" />
            Branches
          </Button>
        )}

        {onOpenFlushModal && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenFlushModal}
            data-testid="flush-btn"
            title="Executar Flush em lote: checa pipelines, dispara pendentes e avança aprovadas para QA"
          >
            <Zap className="w-3.5 h-3.5" />
            Flush
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isFetching}
          data-testid="refresh-btn"
          title="Recarregar dados do ClickUp e GitLab"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Atualizar
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          data-testid="theme-toggle"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </Button>
      </div>
    </header>
  );
};