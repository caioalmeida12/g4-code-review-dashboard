import { describe, expect, it } from 'vitest';
import {
  buildPipelineReturnPayload,
  classifyJobTraceInfraError,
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

  it('monta comentário e tag detectando o repo real sem travar em front-end', () => {
    expect(buildPipelineReturnPayload('desenvolvimento/flex-api-ts')).toEqual({
      comment: 'Corrigir pipeline (flex-api-ts)',
      tag: 'cr-corrigir',
    });
    expect(buildPipelineReturnPayload('desenvolvimento/flex-case-front-end')).toEqual({
      comment: 'Corrigir pipeline (flex-case-front-end)',
      tag: 'cr-front-end-corrigir',
    });
    expect(buildPipelineReturnPayload(undefined)).toEqual({
      comment: 'Corrigir pipeline',
      tag: 'cr-corrigir',
    });
  });

  it('detecta erro de autenticação/token no log do install-deps como falha de infra/CI', () => {
    const trace = `
2026-12-07T21:20:41.608310Z 01O remote: HTTP Basic: Access denied. The provided password or token is incorrect
2026-12-07T21:20:41.608311Z 01O fatal: Authentication failed for 'https://git.g4flex.com.br:8081/desenvolvimento/flex-telemetry-tools.git/'
`;
    const diag = classifyJobTraceInfraError(trace, 'install-deps');
    expect(diag.isInfraError).toBe(true);
    expect(diag.category).toBe('auth');
    expect(diag.summary).toContain('install-deps');
    expect(diag.snippet).toContain('Authentication failed');
  });

  it('não marca falha normal de teste unitário como infra/CI', () => {
    const trace = 'FAIL src/utils/foo.test.ts\nAssertionError: expected 1 to be 2';
    expect(classifyJobTraceInfraError(trace, 'unit-tests')).toEqual({ isInfraError: false });
  });
});
