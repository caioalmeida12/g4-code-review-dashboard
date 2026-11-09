import React from 'react';
import type { ActivityFilters as Filters, ActivityStatus } from '../../types/activity';

interface ActivityFiltersProps {
  value: Filters;
  onChange: (next: Filters) => void;
  availableTags: string[];
  availableAgents: string[];
}

const STATUSES: Array<{ value: '' | ActivityStatus; label: string }> = [
  { value: '', label: 'Todos status' },
  { value: 'started', label: 'started' },
  { value: 'completed', label: 'completed' },
  { value: 'interrupted', label: 'interrupted' },
  { value: 'blocked', label: 'blocked' },
];

const DAYS = [1, 3, 7, 14, 30];

export const ActivityFiltersBar: React.FC<ActivityFiltersProps> = ({
  value,
  onChange,
  availableTags,
  availableAgents,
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
        Tag
        <select
          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
          value={value.tag || ''}
          onChange={(e) => onChange({ ...value, tag: e.target.value })}
          data-testid="filter-tag"
        >
          <option value="">Todas</option>
          {availableTags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-xs text-slate-400">
        Status
        <select
          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
          value={value.status || ''}
          onChange={(e) =>
            onChange({ ...value, status: e.target.value as ActivityStatus | '' })
          }
          data-testid="filter-status"
        >
          {STATUSES.map((status) => (
            <option key={status.value || 'all'} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-xs text-slate-400">
        Agente
        <select
          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
          value={value.agent || ''}
          onChange={(e) => onChange({ ...value, agent: e.target.value })}
          data-testid="filter-agent"
        >
          <option value="">Todos</option>
          {availableAgents.map((agent) => (
            <option key={agent} value={agent}>
              {agent}
            </option>
          ))}
        </select>
      </label>

      <input
        type="search"
        placeholder="Buscar descrição, summary, task_ref…"
        className="min-w-[220px] flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
        value={value.q || ''}
        onChange={(e) => onChange({ ...value, q: e.target.value })}
        data-testid="filter-q"
      />
    </div>
  );
};
