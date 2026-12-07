import { describe, it, expect } from 'vitest';
import {
  classifyFlushChecklistStatus,
  summarizeFlushChecklistPreflight,
  classifyFlushPreflightAction,
  summarizeFlushPreflightBuckets,
} from '../flushChecklistPreflight';

describe('classifyFlushChecklistStatus', () => {
  it('loading enquanto MRs não chegaram', () => {
    expect(
      classifyFlushChecklistStatus({
        proofAttested: true,
        mrIids: null,
        allDiffsReviewed: false,
      }),
    ).toBe('loading');
  });

  it('no_mrs quando lista vazia', () => {
    expect(
      classifyFlushChecklistStatus({
        proofAttested: true,
        mrIids: [],
        allDiffsReviewed: false,
      }),
    ).toBe('no_mrs');
  });

  it('missing_proof tem prioridade sobre diff', () => {
    expect(
      classifyFlushChecklistStatus({
        proofAttested: false,
        mrIids: [1],
        allDiffsReviewed: false,
      }),
    ).toBe('missing_proof');
  });

  it('missing_diff quando prova ok mas diffs incompletos', () => {
    expect(
      classifyFlushChecklistStatus({
        proofAttested: true,
        mrIids: [1, 2],
        allDiffsReviewed: false,
      }),
    ).toBe('missing_diff');
  });

  it('ready quando prova e todos os diffs ok', () => {
    expect(
      classifyFlushChecklistStatus({
        proofAttested: true,
        mrIids: [1],
        allDiffsReviewed: true,
      }),
    ).toBe('ready');
  });
});

describe('summarizeFlushChecklistPreflight', () => {
  it('agrega contagens por status', () => {
    expect(
      summarizeFlushChecklistPreflight([
        'ready',
        'ready',
        'missing_proof',
        'missing_diff',
        'no_mrs',
        'loading',
      ]),
    ).toEqual({
      ready: 2,
      missing_proof: 1,
      missing_diff: 1,
      no_mrs: 1,
      loading: 1,
      blocked: 3,
    });
  });
});

describe('classifyFlushPreflightAction', () => {
  const baseMrs = [{ iid: 1, pipeline: { status: 'success' } }];

  it('prioriza conflito mesmo sem prova', () => {
    expect(
      classifyFlushPreflightAction({
        mrs: [{ iid: 1, has_conflicts: true, pipeline: { status: 'success' } }],
        proofAttested: false,
        allDiffsReviewed: false,
      }),
    ).toBe('auto_return_conflict');
  });

  it('marca aguardando revisão quando só falta checklist', () => {
    expect(
      classifyFlushPreflightAction({
        mrs: baseMrs,
        proofAttested: false,
        allDiffsReviewed: false,
        runPipelines: true,
      }),
    ).toBe('waiting_human_review');
  });
});

describe('summarizeFlushPreflightBuckets', () => {
  it('agrega prontas, automáticas e bloqueadas', () => {
    expect(
      summarizeFlushPreflightBuckets([
        'ready_to_advance',
        'auto_return_conflict',
        'waiting_human_review',
        'loading',
      ]),
    ).toEqual({
      ready: 1,
      auto: 1,
      blocked: 1,
      loading: 1,
    });
  });
});
