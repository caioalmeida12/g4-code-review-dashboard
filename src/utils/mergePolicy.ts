import type { CrModel } from './crModel';
import type { BaseMismatchReason } from './baseClassification';

export const PROTECTED_BRANCHES = [
  'main',
  'develop',
  'pre-release',
  'release',
  'lts',
  'legacy',
] as const;

export type ReturnReasonId =
  | 'homolog_wrong_base'
  | 'feature_on_pre_release'
  | 'frozen_on_pre_release'
  | 'mr_not_synced'
  | 'other';

export interface ReturnReason {
  id: ReturnReasonId;
  label: string;
}

export const RETURN_REASONS: ReturnReason[] = [
  {
    id: 'homolog_wrong_base',
    label: 'Base errada (Homolog≥26.9 fora de pre-release)',
  },
  {
    id: 'feature_on_pre_release',
    label: 'Base errada (feature em pre-release)',
  },
  {
    id: 'frozen_on_pre_release',
    label: 'Homolog<26.9 em pre-release (congelado)',
  },
  {
    id: 'mr_not_synced',
    label: 'MR não sincronizada à base',
  },
  {
    id: 'other',
    label: 'Outro',
  },
];

export function isProtectedBranch(branch: string): boolean {
  const name = (branch || '').trim().toLowerCase();
  return (PROTECTED_BRANCHES as readonly string[]).includes(name);
}

/**
 * Squash se source for feature/bugfix (não-protected).
 * Sem squash se source e target forem ambas protected.
 * Na dúvida se source é protected → não squashar.
 */
export function shouldSquash(sourceBranch: string, targetBranch: string): boolean {
  const sourceProtected = isProtectedBranch(sourceBranch);
  const targetProtected = isProtectedBranch(targetBranch);
  if (sourceProtected && targetProtected) return false;
  if (sourceProtected) return false;
  return true;
}

export interface MergeGateInput {
  model: CrModel;
  discussionsResolved: boolean;
  pipelineOk: boolean;
  synced: boolean;
  baseOk: boolean;
}

export interface MergeGateResult {
  allowed: boolean;
  reason: string | null;
}

export function canMergeNewModel(input: MergeGateInput): MergeGateResult {
  if (input.model !== 'new') {
    return { allowed: false, reason: 'Modelo antigo: merge unificado indisponível' };
  }
  if (!input.discussionsResolved) {
    return { allowed: false, reason: 'Discussions da MR não resolvidas' };
  }
  if (!input.pipelineOk) {
    return { allowed: false, reason: 'Pipeline não está verde' };
  }
  if (!input.synced) {
    return { allowed: false, reason: 'MR não sincronizada à base-alvo' };
  }
  if (!input.baseOk) {
    return { allowed: false, reason: 'Base do MR incorreta para a task' };
  }
  return { allowed: true, reason: null };
}

export function mismatchToReturnReason(
  mismatch: BaseMismatchReason | null,
): ReturnReasonId | null {
  if (!mismatch) return null;
  if (mismatch === 'frozen_invalid') return 'frozen_on_pre_release';
  return mismatch;
}

export function buildReturnComment(
  reasonId: ReturnReasonId,
  otherText?: string,
): string {
  const reason = RETURN_REASONS.find((r) => r.id === reasonId);
  const label = reason?.label || reasonId;
  const lines = [
    '**CR — Devolver pedindo correção**',
    '',
    `Motivo: ${label}`,
  ];
  if (reasonId === 'other' && otherText?.trim()) {
    lines.push(`Detalhe: ${otherText.trim()}`);
  }
  if (reasonId === 'homolog_wrong_base') {
    lines.push(
      '',
      'Homologação ≥26.9 deve mirar `pre-release`. Ajuste a base (dev dono da task) e reabra/atualize o MR.',
    );
  }
  if (reasonId === 'feature_on_pre_release') {
    lines.push(
      '',
      'Feature/genérico deve mirar `develop`, não `pre-release`.',
    );
  }
  if (reasonId === 'frozen_on_pre_release') {
    lines.push(
      '',
      'Homologação <26.9 está congelada: não continuar em `pre-release`.',
    );
  }
  if (reasonId === 'mr_not_synced') {
    lines.push('', 'Sincronize o MR com a base-alvo antes de pedir novo review.');
  }
  lines.push('', '_Migração/correção de base é responsabilidade do dev dono da task._');
  return lines.join('\n');
}
