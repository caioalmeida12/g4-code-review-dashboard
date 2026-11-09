import { describe, it, expect } from 'vitest';
import {
  PROOF_ATTESTATION_REASON,
  PROOF_TOGGLE_SEEN_LABEL,
  PROOF_TOGGLE_NOT_FOUND_LABEL,
  proofToggleFromFlags,
  requireProofAttested,
} from '../proofAttestation';

describe('requireProofAttested', () => {
  it('bloqueia quando não atestado', () => {
    expect(requireProofAttested(false)).toEqual({
      ok: false,
      reason: PROOF_ATTESTATION_REASON,
    });
    expect(requireProofAttested(undefined)).toEqual({
      ok: false,
      reason: PROOF_ATTESTATION_REASON,
    });
  });

  it('permite quando atestado', () => {
    expect(requireProofAttested(true)).toEqual({ ok: true, reason: null });
  });

  it('expõe copy estável do toggle', () => {
    expect(PROOF_TOGGLE_SEEN_LABEL).toMatch(/vi a prova/i);
    expect(PROOF_TOGGLE_NOT_FOUND_LABEL).toMatch(/não encontrei/i);
  });

  it('mapeia flags para valor do toggle', () => {
    expect(proofToggleFromFlags(false, false)).toBe('unset');
    expect(proofToggleFromFlags(true, false)).toBe('seen');
    expect(proofToggleFromFlags(false, true)).toBe('not_found');
  });
});
