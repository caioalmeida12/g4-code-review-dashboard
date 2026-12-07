import { describe, expect, it } from 'vitest';
import {
  classifyPipelineHealth,
  isNonBlockingPipelineJob,
  pipelineCountsAsSuccess,
} from '../pipelineJobPolicy';

describe('pipelineJobPolicy', () => {
  it('reconhece pnpm-audit e clickup-on-pipeline-fail como aviso', () => {
    expect(isNonBlockingPipelineJob('pnpm-audit')).toBe(true);
    expect(isNonBlockingPipelineJob('PNPM-AUDIT')).toBe(true);
    expect(isNonBlockingPipelineJob('clickup-on-pipeline-fail')).toBe(true);
    expect(isNonBlockingPipelineJob('pnpm-audit:node')).toBe(true);
    expect(isNonBlockingPipelineJob('unit-tests')).toBe(false);
  });

  it('falha só desses jobs vira warning e conta como sucesso para o gate', () => {
    const jobs = [
      { name: 'unit-tests', status: 'success' },
      { name: 'pnpm-audit', status: 'failed' },
      { name: 'clickup-on-pipeline-fail', status: 'failed' },
    ];
    expect(classifyPipelineHealth('failed', jobs)).toBe('warning');
    expect(pipelineCountsAsSuccess('failed', jobs)).toBe(true);
  });

  it('falha real continua failed mesmo com aviso junto', () => {
    const jobs = [
      { name: 'unit-tests', status: 'failed' },
      { name: 'pnpm-audit', status: 'failed' },
    ];
    expect(classifyPipelineHealth('failed', jobs)).toBe('failed');
    expect(pipelineCountsAsSuccess('failed', jobs)).toBe(false);
  });

  it('sem jobs, failed permanece bloqueante', () => {
    expect(classifyPipelineHealth('failed', [])).toBe('failed');
    expect(pipelineCountsAsSuccess('success', [])).toBe(true);
  });
});
