import { describe, it, expect } from 'vitest';
import {
  PROOF_ATTESTATION_REASON,
  PROOF_ATTESTATION_CHECKBOX_LABEL,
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

  it('expõe copy estável do checkbox', () => {
    expect(PROOF_ATTESTATION_CHECKBOX_LABEL).toMatch(/vi a prova/i);
  });
});
