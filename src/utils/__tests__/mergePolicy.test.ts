import { describe, it, expect } from 'vitest';
import {
  isProtectedBranch,
  shouldSquash,
  canMergeNewModel,
  RETURN_REASONS,
  buildReturnComment,
} from '../mergePolicy';

describe('isProtectedBranch / shouldSquash', () => {
  it('reconhece protected branches', () => {
    expect(isProtectedBranch('main')).toBe(true);
    expect(isProtectedBranch('develop')).toBe(true);
    expect(isProtectedBranch('pre-release')).toBe(true);
    expect(isProtectedBranch('release')).toBe(true);
    expect(isProtectedBranch('lts')).toBe(true);
    expect(isProtectedBranch('legacy')).toBe(true);
    expect(isProtectedBranch('fix/foo')).toBe(false);
  });

  it('squash quando source é feature/bugfix', () => {
    expect(shouldSquash('fix/17tmpu8hdrh-filtro-develop', 'pre-release')).toBe(true);
    expect(shouldSquash('feat/algo-develop', 'develop')).toBe(true);
  });

  it('sem squash quando source e target são protected', () => {
    expect(shouldSquash('pre-release', 'develop')).toBe(false);
    expect(shouldSquash('develop', 'main')).toBe(false);
  });

  it('na dúvida se source é protected → não squashar', () => {
    expect(shouldSquash('main', 'develop')).toBe(false);
  });
});

describe('canMergeNewModel', () => {
  const ok = {
    model: 'new' as const,
    discussionsResolved: true,
    pipelineOk: true,
    synced: true,
    baseOk: true,
    proofAttested: true,
  };

  it('permite merge só com todas as pré-condições', () => {
    expect(canMergeNewModel(ok)).toEqual({ allowed: true, reason: null });
  });

  it('bloqueia no modelo antigo', () => {
    expect(canMergeNewModel({ ...ok, model: 'old' }).allowed).toBe(false);
  });

  it('bloqueia discussions abertas, pipeline, sync ou base', () => {
    expect(canMergeNewModel({ ...ok, discussionsResolved: false }).allowed).toBe(false);
    expect(canMergeNewModel({ ...ok, pipelineOk: false }).allowed).toBe(false);
    expect(canMergeNewModel({ ...ok, synced: false }).allowed).toBe(false);
    expect(canMergeNewModel({ ...ok, baseOk: false }).allowed).toBe(false);
  });

  it('bloqueia sem atestado de prova', () => {
    expect(canMergeNewModel({ ...ok, proofAttested: false }).allowed).toBe(false);
    expect(canMergeNewModel({ ...ok, proofAttested: undefined }).reason).toMatch(
      /prova de comportamento não atestada/i,
    );
  });
});

describe('RETURN_REASONS / buildReturnComment', () => {
  it('lista motivos fechados do handoff', () => {
    const ids = RETURN_REASONS.map((r) => r.id);
    expect(ids).toContain('homolog_wrong_base');
    expect(ids).toContain('feature_on_pre_release');
    expect(ids).toContain('feature_wrong_base');
    expect(ids).toContain('frozen_on_pre_release');
    expect(ids).toContain('mr_not_synced');
    expect(ids).toContain('missing_proof');
    expect(ids).toContain('other');
  });

  it('monta comentário legível com motivo', () => {
    const text = buildReturnComment('homolog_wrong_base');
    expect(text).toMatch(/devolver|correção|base/i);
    expect(text).toContain('pre-release');
  });

  it('inclui texto livre no motivo other', () => {
    const text = buildReturnComment('other', 'rebase pendente com develop');
    expect(text).toContain('rebase pendente com develop');
  });

  it('comenta ausência de prova', () => {
    const text = buildReturnComment('missing_proof');
    expect(text).toMatch(/prova de comportamento/i);
  });

  it('comenta migração main/master → develop', () => {
    const text = buildReturnComment('feature_wrong_base');
    expect(text).toMatch(/develop/i);
    expect(text).toMatch(/main|master/i);
  });
});
