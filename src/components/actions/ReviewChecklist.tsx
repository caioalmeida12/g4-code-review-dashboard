import React, { useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  GitMerge,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  ChecklistStepStatus,
  ReviewIntentionResult,
  ReviewPrimaryActionId,
} from '../../utils/resolveReviewIntention';
import {
  explainPrimaryCtaDisabled,
  explainProofStepLocked,
} from '../../utils/resolveReviewIntention';
import {
  proofToggleFromFlags,
  type ProofToggleValue,
} from '../../utils/proofAttestation';
import { DisabledTitleWrap } from './DisabledTitleWrap';
import { TaskCommentsPanel } from './TaskCommentsPanel';

export interface ReviewChecklistProps {
  intention: ReviewIntentionResult;
  taskId: string;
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
  /**
   * `inline` — painel completo (aba Detalhes).
   * `dock` — barra compacta no rodapé; painel sobe sob demanda (Diff/Pipeline).
   */
  layout?: 'inline' | 'dock';
  dockOpen?: boolean;
  onDockOpenChange?: (open: boolean) => void;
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

function stepDone(status: ChecklistStepStatus): boolean {
  return status === 'ok' || status === 'done';
}

function stepWarn(status: ChecklistStepStatus): boolean {
  return status === 'fail' || status === 'not_found';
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

function DockPill({
  label,
  status,
  testId,
}: {
  label: string;
  status: ChecklistStepStatus;
  testId: string;
}) {
  const tone = stepDone(status)
    ? 'border-emerald-700/70 text-emerald-300 bg-emerald-950/40'
    : stepWarn(status)
      ? 'border-amber-700/70 text-amber-300 bg-amber-950/40'
      : 'border-slate-700 text-slate-400 bg-slate-900/60';
  const mark = stepDone(status) ? '✓' : stepWarn(status) ? '!' : '·';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${tone}`}
      data-testid={testId}
      title={`${label} — ${statusText(status)}`}
    >
      <span aria-hidden>{mark}</span>
      {label}
    </span>
  );
}

export const ReviewChecklist: React.FC<ReviewChecklistProps> = ({
  intention,
  taskId,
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
  layout = 'inline',
  dockOpen = false,
  onDockOpenChange,
}) => {
  const [othersOpen, setOthersOpen] = useState(false);
  const { steps, primary, shortCircuit } = intention;
  const primaryDisabled = !primary.enabled || primaryPending;
  const primaryDisabledTitle = explainPrimaryCtaDisabled(intention, primaryPending);
  const proofLockedTitle = explainProofStepLocked(intention);

  const pendingCount = [
    steps.base.status,
    steps.proof.status,
    steps.diff.status,
    steps.pipeline.status,
  ].filter((s) => !stepDone(s) && s !== 'unavailable').length;

  const handleProofValueChange = (next: ProofToggleValue) => {
    if (next === 'seen') {
      onProofAttestedChange(true);
      onProofNotFoundChange(false);
      return;
    }
    if (next === 'not_found') {
      onProofAttestedChange(false);
      onProofNotFoundChange(true);
      return;
    }
    onProofAttestedChange(false);
    onProofNotFoundChange(false);
  };

  const stepsList = ({
    interactiveDiff,
  }: {
    interactiveDiff: boolean;
  }) => (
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

      <li className="space-y-2" data-testid="checklist-step-proof">
        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
          {STEP_LABELS.proof}
        </p>
        <div
          className={steps.proof.locked ? 'opacity-40' : undefined}
          title={proofLockedTitle || undefined}
        >
          <TaskCommentsPanel
            taskId={taskId}
            taskUrl={taskUrl}
            proofValue={proofToggleFromFlags(proofAttested, proofNotFound)}
            proofToggleDisabled={steps.proof.locked}
            proofToggleDisabledTitle={proofLockedTitle}
            onProofValueChange={handleProofValueChange}
          />
        </div>
      </li>

      <li
        className={`${steps.diff.locked ? 'opacity-40 pointer-events-none' : ''}`}
        data-testid="checklist-step-diff"
      >
        {steps.diff.status === 'unavailable' ||
        steps.diff.status === 'loading' ||
        !interactiveDiff ? (
          <span className="flex items-start gap-2 text-slate-400">
            <span className="w-4 text-center">
              {stepDone(steps.diff.status) ? '☑' : '☐'}
            </span>
            {STEP_LABELS.diff} — {statusText(steps.diff.status)}
            {shortCircuit ? (
              <span className="text-slate-500"> — bloqueado</span>
            ) : null}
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
  );

  const actionsBlock = ({
    includePrimary,
  }: {
    includePrimary: boolean;
  }) => (
    <div className="pt-2 border-t border-slate-800 space-y-2">
      {includePrimary && (
        <DisabledTitleWrap disabled={primaryDisabled} title={primaryDisabledTitle}>
          <button
            type="button"
            disabled={primaryDisabled}
            title={primaryDisabledTitle || undefined}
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
        </DisabledTitleWrap>
      )}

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
        <a href={taskUrl} target="_blank" rel="noreferrer" className="sr-only">
          ClickUp
        </a>
      )}
    </div>
  );
  if (layout === 'inline') {
    return (
      <div
        className="w-full rounded-lg border border-slate-700 bg-slate-950/50 p-3 space-y-3"
        data-testid="review-checklist"
        data-layout="inline"
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Checklist desta tarefa
        </p>
        {stepsList({ interactiveDiff: true })}
        {actionsBlock({ includePrimary: true })}
      </div>
    );
  }

  const setOpen = (open: boolean) => onDockOpenChange?.(open);

  return (
    <div
      className="relative w-full"
      data-testid="review-checklist"
      data-layout="dock"
      data-dock-open={dockOpen ? 'true' : 'false'}
    >
      {dockOpen && (
        <div
          className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-lg border border-slate-600 bg-slate-950 shadow-2xl shadow-black/50 max-h-[min(62vh,520px)] flex flex-col overflow-hidden"
          data-testid="checklist-dock-panel"
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-slate-900/80 shrink-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Checklist desta tarefa
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
              data-testid="checklist-dock-close"
            >
              <X className="w-3.5 h-3.5" />
              Fechar
            </button>
          </div>
          <div className="p-3 space-y-3 overflow-y-auto min-h-0">
            {stepsList({ interactiveDiff: false })}
            {actionsBlock({ includePrimary: false })}
          </div>
        </div>
      )}

      <div
        className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-2 flex flex-wrap items-center gap-2"
        data-testid="checklist-dock-bar"
      >
        <button
          type="button"
          onClick={() => setOpen(!dockOpen)}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded border transition-colors ${
            dockOpen
              ? 'bg-slate-800 text-slate-100 border-slate-500'
              : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
          }`}
          data-testid="checklist-dock-toggle"
          aria-expanded={dockOpen}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Checklist
          {pendingCount > 0 ? (
            <span className="text-[10px] font-normal text-amber-300">
              {pendingCount} pend.
            </span>
          ) : (
            <span className="text-[10px] font-normal text-emerald-400">ok</span>
          )}
          {dockOpen ? (
            <ChevronDown className="w-3 h-3" />
          ) : (
            <ChevronRight className="w-3 h-3" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-1" data-testid="checklist-dock-pills">
          <DockPill label="Base" status={steps.base.status} testId="dock-pill-base" />
          <DockPill label="Prova" status={steps.proof.status} testId="dock-pill-proof" />
          <DockPill label="Diff" status={steps.diff.status} testId="dock-pill-diff" />
          <DockPill
            label="Pipeline"
            status={steps.pipeline.status}
            testId="dock-pill-pipeline"
          />
        </div>

        {steps.diff.status !== 'unavailable' &&
          steps.diff.status !== 'loading' &&
          !steps.diff.locked && (
            <label
              className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer ml-auto sm:ml-0"
              data-testid="checklist-dock-diff"
            >
              <input
                type="checkbox"
                className="rounded border-slate-600"
                checked={diffReviewed}
                onChange={(e) => onDiffReviewedChange(e.target.checked)}
                data-testid="checklist-diff-reviewed"
              />
              Diff revisado
            </label>
          )}

        <DisabledTitleWrap
          disabled={primaryDisabled}
          title={primaryDisabledTitle}
          className="ml-auto inline-flex"
        >
          <button
            type="button"
            disabled={primaryDisabled}
            title={primaryDisabledTitle || undefined}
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
        </DisabledTitleWrap>
      </div>
    </div>
  );
};
