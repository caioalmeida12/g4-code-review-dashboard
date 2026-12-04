import { describe, it, expect } from 'vitest';
import {
  explainPrimaryCtaDisabled,
  explainProofStepLocked,
  resolveReviewIntention,
} from '../resolveReviewIntention';

const baseInput = {
  model: 'old' as const,
  hasMr: true,
  mrsLoading: false,
  baseOk: true,
  proofAttested: true,
  proofNotFound: false,
  diffReviewed: true,
  pipelineOk: true,
  discussionsResolved: true,
  synced: true,
  isMixed: false,
  hasBackEndOk: false,
};

describe('resolveReviewIntention', () => {
  it('short-circuit: base incorreta → devolver base (sem exigir prova/diff)', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      baseOk: false,
      proofAttested: false,
      diffReviewed: false,
    });
    expect(result.primary.id).toBe('return_base');
    expect(result.primary.enabled).toBe(true);
    expect(result.shortCircuit).toBe(true);
    expect(result.steps.diff.locked).toBe(true);
    expect(result.steps.proof.locked).toBe(true);
  });

  it('short-circuit: prova não encontrada → devolver sem prova', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      proofAttested: false,
      proofNotFound: true,
      diffReviewed: false,
    });
    expect(result.primary.id).toBe('return_missing_proof');
    expect(result.primary.enabled).toBe(true);
    expect(result.shortCircuit).toBe(true);
  });

  it('modelo novo feliz → Merge', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      model: 'new',
      isFlexPlatformPrimary: true,
    });
    expect(result.primary.id).toBe('merge');
    expect(result.primary.enabled).toBe(true);
    expect(result.shortCircuit).toBe(false);
  });

  it('modelo novo em repo separado → aprovar e mover QA (sem merge)', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      model: 'new',
      isFlexPlatformPrimary: false,
    });
    expect(result.primary.id).toBe('approve_move_qa');
    expect(result.primary.enabled).toBe(true);
  });

  it('modelo novo com pipeline ruim e checklist completo → devolver pipeline', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      model: 'new',
      pipelineOk: false,
    });
    expect(result.primary.id).toBe('return_pipeline');
    expect(result.primary.enabled).toBe(true);
  });

  it('modelo antigo feliz → aprovar e mover QA', () => {
    const result = resolveReviewIntention(baseInput);
    expect(result.primary.id).toBe('approve_move_qa');
    expect(result.primary.enabled).toBe(true);
  });

  it('modelo antigo mista sem BE ok → aprovar e manter CR', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      isMixed: true,
      hasBackEndOk: false,
    });
    expect(result.primary.id).toBe('approve_keep_cr');
  });

  it('modelo antigo com pipeline ruim → aprovar sem avançar', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      pipelineOk: false,
    });
    expect(result.primary.id).toBe('approve_without_advancing');
  });

  it('checklist incompleto bloqueia CTA de aprovação', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      proofAttested: false,
      diffReviewed: false,
    });
    expect(result.primary.enabled).toBe(false);
    expect(result.primary.id).toBe('approve_move_qa');
  });

  it('sem MR: CTA desabilitado', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      hasMr: false,
      proofAttested: true,
      diffReviewed: false,
    });
    expect(result.primary.enabled).toBe(false);
    expect(result.steps.base.status).toBe('unavailable');
    expect(result.steps.diff.status).toBe('unavailable');
  });

  it('loading de MRs: passos de sistema em loading e CTA off', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      mrsLoading: true,
      proofAttested: true,
      diffReviewed: true,
    });
    expect(result.steps.base.status).toBe('loading');
    expect(result.primary.enabled).toBe(false);
  });
});

describe('explainPrimaryCtaDisabled / explainProofStepLocked', () => {
  it('null quando CTA habilitado', () => {
    const result = resolveReviewIntention(baseInput);
    expect(explainPrimaryCtaDisabled(result)).toBeNull();
  });

  it('explica checklist incompleto (prova + diff)', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      proofAttested: false,
      diffReviewed: false,
    });
    expect(explainPrimaryCtaDisabled(result)).toMatch(/Vi a prova/i);
    expect(explainPrimaryCtaDisabled(result)).toMatch(/Diff revisado/i);
  });

  it('explica loading de MRs', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      mrsLoading: true,
    });
    expect(explainPrimaryCtaDisabled(result)).toMatch(/Aguardando avaliação/i);
  });

  it('explica pending da ação', () => {
    const result = resolveReviewIntention(baseInput);
    expect(explainPrimaryCtaDisabled(result, true)).toMatch(/Aguardando conclusão/i);
  });

  it('explica prova bloqueada por base errada', () => {
    const result = resolveReviewIntention({
      ...baseInput,
      baseOk: false,
    });
    expect(explainProofStepLocked(result)).toMatch(/base do MR/i);
  });
});
