import React from 'react';
import { Card } from '../ui/card';
import { Input } from '../ui/input';
import type { CrActionFilters, CrActionType } from '../../types/crAction';
import { crActionLabel } from '../../utils/crActionStats';

interface ActivityFiltersProps {
  value: CrActionFilters;
  onChange: (next: CrActionFilters) => void;
  availableActions: CrActionType[];
}

const DAYS = [1, 3, 7, 14, 30, 90, 365];

export const ActivityFiltersBar: React.FC<ActivityFiltersProps> = ({
  value,
  onChange,
  availableActions,
}) => {
  return (
    <Card className="flex flex-wrap items-center gap-2 p-3" data-testid="activity-filters">
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Janela
        <select
          className="rounded-md border bg-card px-2 py-1.5 text-xs text-foreground"
          value={value.days || 7}
          onChange={(e) => onChange({ ...value, days: Number(e.target.value) })}
          data-testid="filter-days"
        >
          {DAYS.map((day) => (
            <option key={day} value={day}>
              {day}d
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Ação
        <select
          className="rounded-md border bg-card px-2 py-1.5 text-xs text-foreground"
          value={value.action || ''}
          onChange={(e) =>
            onChange({ ...value, action: e.target.value as CrActionType | '' })
          }
          data-testid="filter-action"
        >
          <option value="">Todas</option>
          {availableActions.map((action) => (
            <option key={action} value={action}>
              {crActionLabel(action)}
            </option>
          ))}
        </select>
      </label>

      <Input
        type="search"
        placeholder="Buscar task, MR, detalhe…"
        className="min-w-[220px] flex-1 h-8 text-xs"
        value={value.q || ''}
        onChange={(e) => onChange({ ...value, q: e.target.value })}
        data-testid="filter-q"
      />
    </Card>
  );
};
