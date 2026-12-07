import { createElement, type ReactNode } from 'react';

/** Status da fila nas cores medidas dos pills do ClickUp G4Flex. */
export function statusTone(raw: string | null | undefined): {
  label: string;
  dotClass: string;
  textClass: string;
  solid: boolean;
} {
  const s = (raw || '').toLowerCase().trim();
  if (s === 'qa' || s.includes('quality') || s.includes('homolog')) {
    return {
      label: 'Em homologação QA',
      dotClass: 'bg-status-qa',
      textClass: 'bg-status-qa text-white',
      solid: true,
    };
  }
  if (s.includes('corre') || s.includes('penden')) {
    return {
      label: 'Pendência / Correção',
      dotClass: 'bg-status-fix',
      textClass: 'bg-status-fix text-white',
      solid: true,
    };
  }
  if (s.includes('aprov') || s.includes('finaliz')) {
    return {
      label: 'Aprovado',
      dotClass: 'bg-status-approved',
      textClass: 'bg-status-approved text-white',
      solid: true,
    };
  }
  if (s.includes('merge')) {
    return {
      label: 'Aguardando merge',
      dotClass: 'bg-status-merge',
      textClass: 'bg-status-merge text-white',
      solid: true,
    };
  }
  if (s.includes('andamento')) {
    return {
      label: 'Em andamento',
      dotClass: 'bg-status-progress',
      textClass: 'bg-status-progress text-white',
      solid: true,
    };
  }
  if (s.includes('review') || s === 'cr') {
    return {
      label: 'Code Review',
      dotClass: 'bg-status-review',
      textClass: 'bg-status-review text-white',
      solid: true,
    };
  }
  return {
    label: raw?.trim() || '—',
    dotClass: 'bg-muted-foreground/70',
    textClass: 'bg-muted text-muted-foreground',
    solid: false,
  };
}

export function queueStatusDot(value: string): string {
  switch (value) {
    case 'code-review':
      return 'bg-status-review';
    case 'qa':
      return 'bg-status-qa';
    case 'correcao':
      return 'bg-status-fix';
    case 'aprovado':
      return 'bg-status-approved';
    default:
      return 'bg-muted-foreground/40';
  }
}

export function StatusPill({
  tone,
  label,
  solid,
}: {
  tone: string;
  label: string;
  solid: boolean;
}): ReactNode {
  return createElement(
    'span',
    {
      className: solid
        ? `inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold uppercase leading-[14px] tracking-[0.03em] ${tone}`
        : `inline-flex items-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium leading-[14px] ${tone}`,
    },
    solid
      ? createElement('span', {
          'aria-hidden': true,
          className: 'size-2 shrink-0 rounded-full border-[1.5px] border-white',
        })
      : null,
    label,
  );
}
