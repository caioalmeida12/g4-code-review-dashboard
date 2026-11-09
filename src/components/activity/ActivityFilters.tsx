import React from 'react';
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
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
      data-testid="activity-filters"
    >
      <label className="flex items-center gap-2 text-xs text-slate-400">
        Janela
        <select
          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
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

      <label className="flex items-center gap-2 text-xs text-slate-400">
        Ação
        <select
          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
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

      <input
        type="search"
        placeholder="Buscar task, MR, detalhe…"
        className="min-w-[220px] flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
        value={value.q || ''}
        onChange={(e) => onChange({ ...value, q: e.target.value })}
        data-testid="filter-q"
      />
    </div>
  );
};
