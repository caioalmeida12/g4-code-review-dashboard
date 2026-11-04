export const PROOF_ATTESTATION_REASON = 'Prova de comportamento não atestada';

export const PROOF_ATTESTATION_CHECKBOX_LABEL = 'Vi a prova na task';

export const PROOF_NOT_FOUND_CHECKBOX_LABEL =
  'Procurei a prova de comportamento e não encontrei';

export const PROOF_NOT_FOUND_RETURN_BUTTON_LABEL =
  'Devolver pedindo prova';

export const PROOF_ATTESTED_AUDIT_COMMENT =
  'CR — Prova de comportamento atestada.';

export interface ProofAttestationResult {
  ok: boolean;
  reason: string | null;
}

export function requireProofAttested(
  proofAttested: boolean | undefined,
): ProofAttestationResult {
  if (proofAttested === true) {
    return { ok: true, reason: null };
  }
  return { ok: false, reason: PROOF_ATTESTATION_REASON };
}
