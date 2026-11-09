import React from 'react';
import { GitPullRequest, LayoutDashboard } from 'lucide-react';
import type { AppPage } from '../../hooks/useAppPage';

interface AppNavProps {
  page: AppPage;
  onChange: (page: AppPage) => void;
}

export const AppNav: React.FC<AppNavProps> = ({ page, onChange }) => {
  const items: Array<{ id: AppPage; label: string; icon: React.ReactNode }> = [
    {
      id: 'review',
      label: 'Code Review',
      icon: <GitPullRequest className="w-3.5 h-3.5" />,
    },
    {
      id: 'activity',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <nav
      className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 p-1"
      aria-label="Navegação principal"
      data-testid="app-nav"
    >
      {items.map((item) => {
        const active = page === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            data-testid={`nav-${item.id}`}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              active
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </nav>
  );
};
