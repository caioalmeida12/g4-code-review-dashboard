import React from 'react';
import type { AppPage } from '../../hooks/useAppPage';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

interface AppNavProps {
  page: AppPage;
  onChange: (page: AppPage) => void;
}

export const AppNav: React.FC<AppNavProps> = ({ page, onChange }) => {
  return (
    <Tabs
      value={page}
      onValueChange={(value) => onChange(value as AppPage)}
      className="gap-0"
    >
      <TabsList
        className="h-8"
        aria-label="Navegação principal"
        data-testid="app-nav"
      >
        <TabsTrigger value="review" className="text-xs px-3" data-testid="nav-review">
          Code Review
        </TabsTrigger>
        <TabsTrigger value="activity" className="text-xs px-3" data-testid="nav-activity">
          Dashboard
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
};