import React, { useEffect, useState } from 'react';
import { ExternalLink, ChevronDown, ChevronRight, Loader2, RotateCcw } from 'lucide-react';
import { useTaskComments } from '../../hooks/entities/useTasks';
import {
  PROOF_ATTESTATION_CHECKBOX_LABEL,
  PROOF_NOT_FOUND_CHECKBOX_LABEL,
  PROOF_NOT_FOUND_RETURN_BUTTON_LABEL,
} from '../../utils/proofAttestation';
import {
  isProofAttestedInSession,
  setProofAttestedInSession,
} from '../../utils/proofAttestationSession';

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
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [proofNotFound, setProofNotFound] = useState(false);
  const { comments, isLoading } = useTaskComments(taskId, true);

  useEffect(() => {
    if (!syncSession || !taskId) return;
    onAttestedChange(isProofAttestedInSession(taskId));
    setProofNotFound(false);
    // Só reidrata ao trocar de task — evita loop com callback do pai.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- taskId
  }, [taskId, syncSession]);

  const handleAttestedChange = (checked: boolean) => {
    if (syncSession) setProofAttestedInSession(taskId, checked);
    onAttestedChange(checked);
    if (checked) setProofNotFound(false);
  };

  const handleNotFoundChange = (checked: boolean) => {
    setProofNotFound(checked);
    if (checked) {
      if (syncSession) setProofAttestedInSession(taskId, false);
      onAttestedChange(false);
    }
  };

  return (
    <div
      className="rounded border border-slate-700 bg-slate-900/60 p-2 space-y-2"
      data-testid="proof-attestation-block"
    >
      <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
        <input
          type="checkbox"
          className="mt-0.5 rounded border-slate-600"
          checked={attested}
          onChange={(e) => handleAttestedChange(e.target.checked)}
          data-testid="proof-attested-checkbox"
        />
        <span>{PROOF_ATTESTATION_CHECKBOX_LABEL}</span>
      </label>

      {onProofNotFound && (
        <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 rounded border-slate-600"
            checked={proofNotFound}
            onChange={(e) => handleNotFoundChange(e.target.checked)}
            data-testid="proof-not-found-checkbox"
          />
          <span>{PROOF_NOT_FOUND_CHECKBOX_LABEL}</span>
        </label>
      )}

      {onProofNotFound && proofNotFound && (
        <button
          type="button"
          onClick={() => void onProofNotFound()}
          disabled={proofNotFoundPending}
          className="inline-flex items-center gap-1.5 text-xs text-white bg-amber-600 hover:bg-amber-500 font-semibold px-3 py-1.5 rounded transition-colors disabled:opacity-50"
          data-testid="proof-not-found-return-btn"
        >
          {proofNotFoundPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RotateCcw className="w-3.5 h-3.5" />
          )}
          {PROOF_NOT_FOUND_RETURN_BUTTON_LABEL}
        </button>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        {taskUrl && (
          <a
            href={taskUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300"
            data-testid="proof-open-clickup-link"
          >
            <ExternalLink className="w-3 h-3" /> Abrir no ClickUp
          </a>
        )}
        <button
          type="button"
          onClick={() => setCommentsOpen((v) => !v)}
          className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200"
          data-testid="proof-comments-toggle"
        >
          {commentsOpen ? (
            <ChevronDown className="w-3 h-3" />
          ) : (
            <ChevronRight className="w-3 h-3" />
          )}
          Comentários recentes
        </button>
      </div>

      {commentsOpen && (
        <ul
          className="max-h-32 overflow-y-auto space-y-1.5 text-[10px] text-slate-400 border-t border-slate-800 pt-2"
          data-testid="proof-comments-list"
        >
          {isLoading && <li>Carregando…</li>}
          {!isLoading && comments.length === 0 && (
            <li className="text-amber-400/90">Nenhum comentário listado na task.</li>
          )}
          {comments.map((c) => (
            <li key={c.id} className="whitespace-pre-wrap break-words">
              {c.user && <span className="text-slate-500">{c.user}: </span>}
              {c.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
