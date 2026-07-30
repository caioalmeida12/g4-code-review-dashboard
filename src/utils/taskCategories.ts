import type { ClickUpTask } from '../types/task';

export type TaskCategory = 'CORRECAO' | 'PENDENTE' | 'PARCIAL' | 'OK';

export interface TaskCategoryInfo {
  id: TaskCategory;
  label: string;
  badge: string;
  order: number;
  bgClass: string;
  borderClass: string;
  textClass: string;
}

export const TASK_CATEGORIES: Record<TaskCategory, TaskCategoryInfo> = {
  CORRECAO: {
    id: 'CORRECAO',
    label: '⚠️ PENDÊNCIA / CORREÇÃO',
    badge: '⚠️ PENDÊNCIA / CORREÇÃO',
    order: 1,
    bgClass: 'bg-rose-950/60',
    borderClass: 'border-rose-800/80',
    textClass: 'text-rose-400',
  },
  PENDENTE: {
    id: 'PENDENTE',
    label: '⏳ CR PENDENTE',
    badge: '⏳ CR PENDENTE',
    order: 2,
    bgClass: 'bg-amber-950/60',
    borderClass: 'border-amber-800/80',
    textClass: 'text-amber-400',
  },
  PARCIAL: {
    id: 'PARCIAL',
    label: '🔄 FRONT OK (AGUARDANDO BACKEND)',
    badge: '🔄 FRONT OK (AGUARDANDO BACKEND)',
    order: 3,
    bgClass: 'bg-cyan-950/60',
    borderClass: 'border-cyan-800/80',
    textClass: 'text-cyan-400',
  },
  OK: {
    id: 'OK',
    label: '✅ CR 100% OK (PRONTA QA)',
    badge: '✅ CR 100% OK (PRONTA QA)',
    order: 4,
    bgClass: 'bg-emerald-950/60',
    borderClass: 'border-emerald-800/80',
    textClass: 'text-emerald-400',
  },
};

export function getTaskCategory(task: ClickUpTask): TaskCategory {
  const tags = (task.tags || []).map((t) => t.name.toLowerCase());
  const hasFrontOk = tags.includes('cr-front-end-ok') || tags.includes('cr-front-ok');
  const hasBackOk = tags.includes('cr-backend-ok') || tags.includes('cr-back-ok');
  const hasCorrigir = tags.some(
    (tag) => tag.includes('corrigir') || tag.includes('pendencia') || tag.includes('pendência')
  );
  const isOnlyFront =
    !hasBackOk && (hasFrontOk || tags.some((t) => t.includes('front-end')));

  if (hasFrontOk) {
    if (hasBackOk || isOnlyFront) {
      return 'OK';
    }
    return 'PARCIAL';
  } else if (hasCorrigir) {
    return 'CORRECAO';
  } else if (hasBackOk) {
    return 'PARCIAL';
  } else {
    return 'PENDENTE';
  }
}
