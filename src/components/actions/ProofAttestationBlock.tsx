import React, { useEffect, useState } from 'react';
import {
  proofToggleFromFlags,
  type ProofToggleValue,
} from '../../utils/proofAttestation';
import {
  isProofAttestedInSession,
  setProofAttestedInSession,
} from '../../utils/proofAttestationSession';
import { TaskCommentsPanel } from './TaskCommentsPanel';

interface ProofAttestationBlockProps {
  taskId: string;
  taskUrl?: string | null;
  attested: boolean;
  onAttestedChange: (value: boolean) => void;
  /** Se true, sincroniza com o mapa de sessão (FlushModal). */
  syncSession?: boolean;
  /** Um clique: devolver com comentário missing_proof já montado. */
  onProofNotFound?: () => void | Promise<void>;
  proofNotFoundPending?: boolean;
}

export const ProofAttestationBlock: React.FC<ProofAttestationBlockProps> = ({
  taskId,
  taskUrl,
  attested,
  onAttestedChange,
  syncSession = true,
  onProofNotFound,
  proofNotFoundPending = false,
}) => {
  const [proofNotFound, setProofNotFound] = useState(false);

  useEffect(() => {
    if (!syncSession || !taskId) return;
    onAttestedChange(isProofAttestedInSession(taskId));
    setProofNotFound(false);
    // Só reidrata ao trocar de task — evita loop com callback do pai.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- taskId
  }, [taskId, syncSession]);

  const handleProofValueChange = (next: ProofToggleValue) => {
    if (next === 'seen') {
      if (syncSession) setProofAttestedInSession(taskId, true);
      onAttestedChange(true);
      setProofNotFound(false);
      return;
    }
    if (next === 'not_found') {
      if (syncSession) setProofAttestedInSession(taskId, false);
      onAttestedChange(false);
      setProofNotFound(true);
      return;
    }
    if (syncSession) setProofAttestedInSession(taskId, false);
    onAttestedChange(false);
    setProofNotFound(false);
  };

  return (
    <div data-testid="proof-attestation-block">
      <TaskCommentsPanel
        taskId={taskId}
        taskUrl={taskUrl}
        proofValue={proofToggleFromFlags(attested, proofNotFound)}
        onProofValueChange={handleProofValueChange}
        allowNotFound={Boolean(onProofNotFound)}
        onReturnMissingProof={onProofNotFound}
        returnMissingProofPending={proofNotFoundPending}
      />
    </div>
  );
};
