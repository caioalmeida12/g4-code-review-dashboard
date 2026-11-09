import { describe, it, expect } from 'vitest';
import {
  classifyFlushChecklistStatus,
  summarizeFlushChecklistPreflight,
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
