import React, { useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitMerge,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { ReviewIntentionResult, ReviewPrimaryActionId } from '../../utils/resolveReviewIntention';
import {
  PROOF_ATTESTATION_CHECKBOX_LABEL,
  PROOF_NOT_FOUND_CHECKBOX_LABEL,
} from '../../utils/proofAttestation';

export interface ReviewChecklistProps {
  intention: ReviewIntentionResult;
  taskUrl?: string | null;
  proofAttested: boolean;
  proofNotFound: boolean;
  diffReviewed: boolean;
  onProofAttestedChange: (value: boolean) => void;
  onProofNotFoundChange: (value: boolean) => void;
  onDiffReviewedChange: (value: boolean) => void;
  onPrimaryAction: (id: ReviewPrimaryActionId) => void;
  onOtherAction: (id: OtherReviewActionId) => void;
  primaryPending?: boolean;
  otherActionIds: OtherReviewActionId[];
}

export type OtherReviewActionId =
  | 'return_generic'
  | 'approve_without_advancing'
  | 'approve_move_qa'
  | 'merge'
  | 'open_clickup';

const STEP_LABELS = {
  base: 'Base do MR',
  proof: 'Prova de comportamento',
  diff: 'Diff revisado',
  pipeline: 'Pipeline / discussões',
} as const;

function statusText(status: string): string {
  switch (status) {
    case 'ok':
    case 'done':
      return 'ok';
    case 'fail':
      return 'falhou';
    case 'pending':
      return 'pendente';
    case 'not_found':
      return 'não encontrada';
    case 'unavailable':
      return 'sem MR';
    case 'loading':
      return 'avaliando…';
    default:
      return status;
  }
}

function PrimaryIcon({ id }: { id: ReviewPrimaryActionId }) {
  if (id === 'merge') return <GitMerge className="w-3.5 h-3.5" />;
  if (id.startsWith('return')) return <RotateCcw className="w-3.5 h-3.5" />;
  return <CheckCircle className="w-3.5 h-3.5" />;
}

function primaryButtonClass(id: ReviewPrimaryActionId): string {
  if (id.startsWith('return')) {
    return 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/20';
  }
  return 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20';
}

const OTHER_LABELS: Record<OtherReviewActionId, string> = {
  return_generic: 'Devolver / Enviar para correção',
  approve_without_advancing: 'Aprovar sem avançar',
  approve_move_qa: 'Aprovar e Mover',
  merge: 'Merge',
  open_clickup: 'Abrir no ClickUp',
};

export const ReviewChecklist: React.FC<ReviewChecklistProps> = ({
  intention,
  taskUrl,
  proofAttested,
  proofNotFound,
  diffReviewed,
  onProofAttestedChange,
  onProofNotFoundChange,
  onDiffReviewedChange,
  onPrimaryAction,
  onOtherAction,
  primaryPending = false,
  otherActionIds,
}) => {
  const [othersOpen, setOthersOpen] = useState(false);
  const { steps, primary, shortCircuit } = intention;

  return (
    <div
      className="w-full rounded-lg border border-slate-700 bg-slate-950/50 p-3 space-y-3"
      data-testid="review-checklist"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Checklist desta tarefa
      </p>

      <ul className="space-y-2 text-xs text-slate-200">
        <li className="flex items-start gap-2" data-testid="checklist-step-base">
          <span className="mt-0.5 shrink-0 w-4 text-center">
            {steps.base.status === 'loading' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
            ) : steps.base.status === 'ok' ? (
              '☑'
            ) : steps.base.status === 'fail' ? (
              <span className="text-amber-400">⚠</span>
            ) : (
              '☐'
            )}
          </span>
          <span>
            {STEP_LABELS.base}
            <span className="text-slate-500"> — {statusText(steps.base.status)}</span>
          </span>
        </li>

        <li
          className={`space-y-1.5 ${steps.proof.locked ? 'opacity-40 pointer-events-none' : ''}`}
          data-testid="checklist-step-proof"
        >
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 rounded border-slate-600"
              checked={proofAttested}
              disabled={steps.proof.locked || proofNotFound}
              onChange={(e) => {
                onProofAttestedChange(e.target.checked);
                if (e.target.checked) onProofNotFoundChange(false);
              }}
              data-testid="checklist-proof-attested"
            />
            <span>{PROOF_ATTESTATION_CHECKBOX_LABEL}</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer pl-0">
            <input
              type="checkbox"
              className="mt-0.5 rounded border-slate-600"
              checked={proofNotFound}
              disabled={steps.proof.locked}
              onChange={(e) => {
                onProofNotFoundChange(e.target.checked);
                if (e.target.checked) onProofAttestedChange(false);
              }}
              data-testid="checklist-proof-not-found"
            />
            <span>{PROOF_NOT_FOUND_CHECKBOX_LABEL}</span>
          </label>
        </li>

        <li
          className={`${steps.diff.locked ? 'opacity-40 pointer-events-none' : ''}`}
          data-testid="checklist-step-diff"
        >
          {steps.diff.status === 'unavailable' || steps.diff.status === 'loading' ? (
            <span className="flex items-start gap-2 text-slate-400">
              <span className="w-4 text-center">☐</span>
              {STEP_LABELS.diff} — {statusText(steps.diff.status)}
            </span>
          ) : (
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 rounded border-slate-600"
                checked={diffReviewed}
                disabled={steps.diff.locked}
                onChange={(e) => onDiffReviewedChange(e.target.checked)}
                data-testid="checklist-diff-reviewed"
              />
              <span>
                {STEP_LABELS.diff}
                {shortCircuit ? (
                  <span className="text-slate-500"> — bloqueado</span>
                ) : null}
              </span>
            </label>
          )}
        </li>

        <li className="flex items-start gap-2" data-testid="checklist-step-pipeline">
          <span className="mt-0.5 shrink-0 w-4 text-center">
            {steps.pipeline.status === 'loading' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
            ) : steps.pipeline.status === 'ok' ? (
              '☑'
            ) : steps.pipeline.status === 'fail' ? (
              <span className="text-amber-400">⚠</span>
            ) : (
              '☐'
            )}
          </span>
          <span>
            {STEP_LABELS.pipeline}
            <span className="text-slate-500">
              {' '}
              — {statusText(steps.pipeline.status)}
            </span>
          </span>
        </li>
      </ul>

      <div className="pt-2 border-t border-slate-800 space-y-2">
        <button
          type="button"
          disabled={!primary.enabled || primaryPending}
          onClick={() => onPrimaryAction(primary.id)}
          className={`inline-flex items-center gap-1.5 text-xs text-white font-semibold px-3 py-1.5 rounded transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed ${primaryButtonClass(primary.id)}`}
          data-testid="checklist-primary-cta"
        >
          {primaryPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <PrimaryIcon id={primary.id} />
          )}
          {primary.label}
        </button>

        {otherActionIds.length > 0 && (
          <div data-testid="checklist-other-options">
            <button
              type="button"
              onClick={() => setOthersOpen((o) => !o)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300 underline-offset-2 hover:underline"
              data-testid="checklist-other-options-toggle"
            >
              {othersOpen ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
              Outras opções
            </button>
            {othersOpen && (
              <ul className="mt-1.5 space-y-1 pl-1">
                {otherActionIds.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onOtherAction(id)}
                      className="text-[11px] text-slate-400 hover:text-slate-200 inline-flex items-center gap-1"
                      data-testid={`checklist-other-${id}`}
                    >
                      {id === 'open_clickup' ? (
                        <ExternalLink className="w-3 h-3" />
                      ) : null}
                      {OTHER_LABELS[id]}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {taskUrl && (
          <a
            href={taskUrl}
            target="_blank"
            rel="noreferrer"
            className="sr-only"
          >
            ClickUp
          </a>
        )}
      </div>
    </div>
  );
};
