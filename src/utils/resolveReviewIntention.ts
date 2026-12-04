export type ReviewPrimaryActionId =
  | 'return_base'
  | 'return_missing_proof'
  | 'return_pipeline'
  | 'merge'
  | 'approve_move_qa'
  | 'approve_keep_cr'
  | 'approve_without_advancing';

export type ChecklistStepStatus =
  | 'ok'
  | 'fail'
  | 'pending'
  | 'done'
  | 'not_found'
  | 'unavailable'
  | 'loading';

export interface ReviewChecklistStep {
  status: ChecklistStepStatus;
  /** Short-circuit bloqueou interação neste passo */
  locked: boolean;
}

export interface ReviewIntentionInput {
  model: 'old' | 'new';
  hasMr: boolean;
  mrsLoading: boolean;
  baseOk: boolean;
  proofAttested: boolean;
  proofNotFound: boolean;
  diffReviewed: boolean;
  pipelineOk: boolean;
  discussionsResolved: boolean;
  synced: boolean;
  isMixed: boolean;
  hasBackEndOk: boolean;
  /** false = repo separado / branch antiga: aprovar e mover QA (não mergear). */
  isFlexPlatformPrimary?: boolean;
}

export interface ReviewIntentionResult {
  shortCircuit: boolean;
  steps: {
    base: ReviewChecklistStep;
    proof: ReviewChecklistStep;
    diff: ReviewChecklistStep;
    pipeline: ReviewChecklistStep;
  };
  primary: {
    id: ReviewPrimaryActionId;
    label: string;
    enabled: boolean;
  };
}

const LABELS: Record<ReviewPrimaryActionId, string> = {
  return_base: 'Devolver — correção de base',
  return_missing_proof: 'Devolver — sem prova',
  return_pipeline: 'Devolver — pipeline/discussões',
  merge: 'Merge',
  approve_move_qa: 'Aprovar e Mover',
  approve_keep_cr: 'Aprovar e manter em Code Review',
  approve_without_advancing: 'Aprovar sem avançar',
};

function happyPrimaryId(input: ReviewIntentionInput): ReviewPrimaryActionId {
  if (input.model === 'new') {
    if (!input.pipelineOk || !input.discussionsResolved || !input.synced) {
      return 'return_pipeline';
    }
    // Repos separados / branches antigas: só aprovar e avançar QA.
    if (input.isFlexPlatformPrimary === false) {
      return 'approve_move_qa';
    }
    return 'merge';
  }
  if (!input.pipelineOk) return 'approve_without_advancing';
  if (input.isMixed && !input.hasBackEndOk) return 'approve_keep_cr';
  return 'approve_move_qa';
}

export function resolveReviewIntention(
  input: ReviewIntentionInput,
): ReviewIntentionResult {
  if (input.mrsLoading) {
    const id = happyPrimaryId({ ...input, pipelineOk: true, discussionsResolved: true, synced: true });
    return {
      shortCircuit: false,
      steps: {
        base: { status: 'loading', locked: false },
        proof: {
          status: input.proofNotFound
            ? 'not_found'
            : input.proofAttested
              ? 'done'
              : 'pending',
          locked: false,
        },
        diff: { status: 'loading', locked: false },
        pipeline: { status: 'loading', locked: false },
      },
      primary: { id, label: LABELS[id], enabled: false },
    };
  }

  if (!input.hasMr) {
    const id = input.model === 'new' ? 'merge' : 'approve_move_qa';
    return {
      shortCircuit: false,
      steps: {
        base: { status: 'unavailable', locked: true },
        proof: {
          status: input.proofNotFound
            ? 'not_found'
            : input.proofAttested
              ? 'done'
              : 'pending',
          locked: false,
        },
        diff: { status: 'unavailable', locked: true },
        pipeline: { status: 'unavailable', locked: true },
      },
      primary: { id, label: LABELS[id], enabled: false },
    };
  }

  if (!input.baseOk) {
    return {
      shortCircuit: true,
      steps: {
        base: { status: 'fail', locked: false },
        proof: { status: 'pending', locked: true },
        diff: { status: 'pending', locked: true },
        pipeline: { status: 'pending', locked: true },
      },
      primary: {
        id: 'return_base',
        label: LABELS.return_base,
        enabled: true,
      },
    };
  }

  if (input.proofNotFound) {
    return {
      shortCircuit: true,
      steps: {
        base: { status: 'ok', locked: false },
        proof: { status: 'not_found', locked: false },
        diff: {
          status: input.diffReviewed ? 'done' : 'pending',
          locked: true,
        },
        pipeline: {
          status: input.pipelineOk ? 'ok' : 'fail',
          locked: true,
        },
      },
      primary: {
        id: 'return_missing_proof',
        label: LABELS.return_missing_proof,
        enabled: true,
      },
    };
  }

  const checklistComplete = input.proofAttested && input.diffReviewed;
  const id = happyPrimaryId(input);
  const newModelGateOk =
    input.pipelineOk && input.discussionsResolved && input.synced;
  const enabled =
    checklistComplete &&
    (input.model === 'old' || id === 'return_pipeline' || newModelGateOk);

  return {
    shortCircuit: false,
    steps: {
      base: { status: 'ok', locked: false },
      proof: {
        status: input.proofAttested ? 'done' : 'pending',
        locked: false,
      },
      diff: {
        status: input.diffReviewed ? 'done' : 'pending',
        locked: false,
      },
      pipeline: {
        status: input.pipelineOk && input.discussionsResolved ? 'ok' : 'fail',
        locked: false,
      },
    },
    primary: {
      id,
      label: LABELS[id],
      enabled,
    },
  };
}

/**
 * Motivo legível quando o CTA primário (avançar/devolver) está desabilitado.
 * `null` se o botão pode ser clicado.
 */
export function explainPrimaryCtaDisabled(
  intention: ReviewIntentionResult,
  primaryPending = false,
): string | null {
  if (primaryPending) return 'Aguardando conclusão da ação…';
  if (intention.primary.enabled) return null;

  const { steps } = intention;
  if (
    steps.base.status === 'loading' ||
    steps.diff.status === 'loading' ||
    steps.pipeline.status === 'loading'
  ) {
    return 'Aguardando avaliação dos MRs…';
  }
  if (steps.base.status === 'unavailable' || steps.diff.status === 'unavailable') {
    return 'Sem MR na task — não é possível usar este CTA';
  }

  const reasons: string[] = [];
  if (steps.proof.status === 'pending') {
    reasons.push('marque "Vi a prova na task"');
  }
  if (steps.diff.status === 'pending') {
    reasons.push('marque "Diff revisado"');
  }
  if (intention.primary.id === 'merge' && steps.pipeline.status === 'fail') {
    reasons.push('pipeline/discussões não estão ok');
  }
  if (reasons.length === 0) {
    return 'Checklist incompleto — conclua os passos pendentes';
  }
  return `Indisponível: ${reasons.join('; ')}`;
}

/** Motivo quando o toggle/passo de prova está bloqueado pelo short-circuit. */
export function explainProofStepLocked(
  intention: ReviewIntentionResult,
): string | null {
  if (!intention.steps.proof.locked) return null;
  if (intention.steps.base.status === 'fail') {
    return 'Bloqueado: corrija a base do MR antes de atestar a prova';
  }
  return 'Bloqueado pelo checklist — resolva o passo anterior';
}
