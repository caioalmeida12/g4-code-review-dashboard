import type { CrModel } from './crModel';
import type { BaseMismatchReason, WrongBaseBranch } from './baseClassification';
import {
  PROOF_ATTESTATION_REASON,
  requireProofAttested,
} from './proofAttestation';

export type { WrongBaseBranch } from './baseClassification';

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
  | 'feature_wrong_base'
  | 'antecipar_wrong_base'
  | 'mr_not_synced'
  | 'missing_proof'
  | 'other';

export interface ReturnReason {
  id: ReturnReasonId;
  label: string;
}

export const RETURN_REASONS: ReturnReason[] = [
  {
    id: 'homolog_wrong_base',
    label: 'Base errada (Homologação / [Pre-release] fora de pre-release)',
  },
  {
    id: 'feature_on_pre_release',
    label: 'Base errada (Sprint / [Develop] em pre-release)',
  },
  {
    id: 'feature_wrong_base',
    label: 'Base errada (Sprint / [Develop] fora de develop — migrar main/master)',
  },
  {
    id: 'antecipar_wrong_base',
    label: 'Base errada (Antecipar fora do mapa 26.6/26.7/26.9)',
  },
  {
    id: 'mr_not_synced',
    label: 'MR não sincronizada à base',
  },
  {
    id: 'missing_proof',
    label: 'Sem prova de comportamento na task',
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
  /** Ausente ou false bloqueia merge (atestado humano da prova na task). */
  proofAttested?: boolean;
}

export const REPOS_SEPARADOS_APPROVE_ONLY_REASON =
  'Repos separados: só aprovar; QA mergeia';

export interface MergeGateResult {
  allowed: boolean;
  reason: string | null;
  /** Modelo novo em repo separado: CR aprova e avança QA; não mergeia. */
  approveOnly?: boolean;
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
  const proof = requireProofAttested(input.proofAttested);
  if (!proof.ok) {
    return { allowed: false, reason: proof.reason || PROOF_ATTESTATION_REASON };
  }
  return { allowed: true, reason: null };
}

export function mismatchToReturnReason(
  mismatch: BaseMismatchReason | null,
): ReturnReasonId | null {
  if (!mismatch) return null;
  return mismatch as ReturnReasonId;
}

const BASE_RETURN_REASONS: ReturnReasonId[] = [
  'homolog_wrong_base',
  'feature_on_pre_release',
  'feature_wrong_base',
  'antecipar_wrong_base',
];

function formatWrongBaseLines(wrongBases: WrongBaseBranch[]): string[] {
  if (wrongBases.length === 0) return [];
  const lines = ['', 'Branches com base errada:'];
  for (const w of wrongBases) {
    const project = w.projectPath ? ` (${w.projectPath})` : '';
    const flow = w.sourceBranch
      ? `\`${w.sourceBranch}\` → \`${w.targetBranch}\``
      : `\`${w.targetBranch}\``;
    lines.push(
      `- MR !${w.mrIid}${project}: ${flow} (esperado: \`${w.expectedTarget}\`)`,
    );
  }
  return lines;
}

export function buildReturnComment(
  reasonId: ReturnReasonId,
  otherText?: string,
  wrongBases?: WrongBaseBranch[],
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
      'Homologação em Massa, Homologação Produção e `[Pre-release]` devem mirar `pre-release` no flex-platform. Ajuste a base (dev dono da task) e reabra/atualize o MR.',
    );
  }
  if (reasonId === 'feature_on_pre_release') {
    lines.push(
      '',
      'Sprint/genérico e `[Develop]` devem mirar `develop`, não `pre-release`.',
    );
  }
  if (reasonId === 'feature_wrong_base') {
    lines.push(
      '',
      'Sprint e `[Develop]` no flex-platform devem mirar `develop`. Migre MRs em `main`/`master` (ou mensais indevidos) para `develop`. Antecipar usa linhas mensais/`release` só quando o título tem `[Antecipar 26.6]`, `[Antecipar 26.7]` ou `[Antecipar 26.9]`.',
    );
  }
  if (reasonId === 'antecipar_wrong_base') {
    lines.push(
      '',
      'Antecipar 26.6 (encerrando) → `junho-26` + `julho-26` + `release`. Antecipar 26.7 → `julho-26` + `release`. Antecipar 26.9 → `release`. Ajuste a base (dev dono).',
    );
  }
  if (reasonId === 'mr_not_synced') {
    lines.push('', 'Sincronize o MR com a base-alvo antes de pedir novo review.');
  }
  if (reasonId === 'missing_proof') {
    lines.push(
      '',
      'Publique a prova de comportamento na task ClickUp (testes, vídeo, print, log antes→depois, etc.) e peça novo review.',
    );
  }
  if (BASE_RETURN_REASONS.includes(reasonId) && wrongBases?.length) {
    lines.push(...formatWrongBaseLines(wrongBases));
  }
  return lines.join('\n');
}
