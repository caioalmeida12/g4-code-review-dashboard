import type { ClickUpTask } from '../types/task';

export type TaskCategory =
  | 'CORRECAO'
  | 'PENDENTE'
  | 'PARCIAL'
  | 'OK_FRONT'
  | 'OK_MIXED'
  | 'OK';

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
    label: '🔄 CR FRONT-END OK (FRONT+BACK - PENDENTE BACK)',
    badge: '🔄 CR FRONT-END OK (FRONT+BACK - PENDENTE BACK)',
    order: 3,
    bgClass: 'bg-purple-950/60',
    borderClass: 'border-purple-800/80',
    textClass: 'text-purple-400',
  },
  OK_FRONT: {
    id: 'OK_FRONT',
    label: '✅ CR 100% OK (APENAS FRONT-END)',
    badge: '✅ CR 100% OK (APENAS FRONT-END)',
    order: 4,
    bgClass: 'bg-emerald-950/60',
    borderClass: 'border-emerald-800/80',
    textClass: 'text-emerald-400',
  },
  OK_MIXED: {
    id: 'OK_MIXED',
    label: '✅ CR 100% OK (FRONT + BACK)',
    badge: '✅ CR 100% OK (FRONT + BACK)',
    order: 5,
    bgClass: 'bg-teal-950/60',
    borderClass: 'border-teal-800/80',
    textClass: 'text-teal-400',
  },
  OK: {
    id: 'OK',
    label: '✅ CR OK',
    badge: '✅ CR OK',
    order: 6,
    bgClass: 'bg-emerald-950/60',
    borderClass: 'border-emerald-800/80',
    textClass: 'text-emerald-400',
  },
};

export function getTaskCategory(task: ClickUpTask): TaskCategory {
  const tags = (task.tags || []).map((t) =>
    (typeof t === 'string' ? t : t.name || '').toLowerCase().trim()
  );

  const hasFrontOk =
    Boolean(task.has_front_ok) ||
    tags.some(
      (t) =>
        t === 'cr-front-end-ok' ||
        t === 'cr-front-ok' ||
        t === 'cr-frontend-ok' ||
        t === 'front-end-ok'
    );

  const hasBackOk =
    Boolean(task.has_back_ok) ||
    tags.some(
      (t) =>
        t === 'cr-back-end-ok' ||
        t === 'cr-backend-ok' ||
        t === 'cr-back-ok' ||
        t === 'back-end-ok'
    );

  const hasCrOk = tags.some((t) => t === 'cr-ok');
  const hasCrCorrigir = tags.some((t) => t === 'cr-corrigir');

  const hasCorrigir =
    hasCrCorrigir ||
    tags.some(
      (tag) =>
        tag.includes('corrigir') ||
        tag.includes('pendencia') ||
        tag.includes('pendência')
    );

  const isMixed =
    Boolean(task.is_mixed || task.touches_backend) ||
    tags.some(
      (t) =>
        t.includes('back-end') ||
        t.includes('backend') ||
        t === 'be'
    );

  // Se já possui aprovação do Front-end (cr-front-end-ok), a aprovação do front é soberana
  // em relação a tags antigas de correção (cr-front-end-corrigir).
  if (hasFrontOk) {
    if (isMixed) {
      if (hasBackOk) {
        return 'OK_MIXED';
      }
      return 'PARCIAL';
    }
    return 'OK_FRONT';
  }

  // Modelo novo: cr-ok sobrescreve cr-corrigir
  if (hasCrOk) {
    return 'OK';
  }

  if (hasCorrigir) {
    return 'CORRECAO';
  }

  return 'PENDENTE';
}
