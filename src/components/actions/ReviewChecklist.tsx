import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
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
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { useBranchMapVersion } from '../../hooks/entities/useBranchMap';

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
   * `inline` — faixa horizontal na aba Detalhes; comentários ficam abaixo, fora da faixa.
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
  proof: 'Prova',
  diff: 'Diff',
  pipeline: 'Pipeline',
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

function StepMark({ status }: { status: ChecklistStepStatus }) {
  if (status === 'loading') {
    return <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />;
  }
  if (stepDone(status)) {
    return <CheckCircle2 className="w-3.5 h-3.5 text-status-approved" />;
  }
  if (stepWarn(status)) {
    return <AlertTriangle className="w-3.5 h-3.5 text-status-qa" />;
  }
  return <Circle className="w-3.5 h-3.5 text-muted-foreground" />;
}

function PrimaryIcon({ id }: { id: ReviewPrimaryActionId }) {
  if (id === 'merge') return <GitMerge className="w-3.5 h-3.5" />;
  if (id.startsWith('return')) return <RotateCcw className="w-3.5 h-3.5" />;
  return <CheckCircle2 className="w-3.5 h-3.5" />;
}

function primaryButtonVariant(id: ReviewPrimaryActionId): 'default' | 'secondary' | 'destructive' {
  if (id.startsWith('return')) return 'secondary';
  return 'default';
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
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
        stepDone(status) && 'text-status-approved',
        stepWarn(status) && 'text-status-qa',
        !stepDone(status) && !stepWarn(status) && 'text-muted-foreground',
      )}
      data-testid={testId}
      title={`${label} — ${statusText(status)}`}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          stepDone(status) && 'bg-status-approved',
          stepWarn(status) && 'bg-status-qa',
          !stepDone(status) && !stepWarn(status) && 'bg-muted-foreground/50',
        )}
      />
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
  const branchMapVersion = useBranchMapVersion();
  void branchMapVersion;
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

  const comments = (
    <div
      className={steps.proof.locked ? 'opacity-40' : undefined}
      title={proofLockedTitle || undefined}
    >
      <TaskCommentsPanel
        taskId={taskId}
        taskUrl={taskUrl}
        title="Prova na task"
        proofValue={proofToggleFromFlags(proofAttested, proofNotFound)}
        proofToggleDisabled={steps.proof.locked}
        proofToggleDisabledTitle={proofLockedTitle}
        onProofValueChange={handleProofValueChange}
        commentsListClassName={layout === 'dock' ? 'max-h-[40vh]' : undefined}
      />
    </div>
  );

  const stepsList = ({
    interactiveDiff,
    orientation,
  }: {
    interactiveDiff: boolean;
    orientation: 'row' | 'stack';
  }) => (
    <ul
      className={cn(
        orientation === 'row'
          ? 'flex flex-1 flex-wrap items-center gap-x-4 gap-y-2 min-w-0'
          : 'space-y-2 text-xs text-foreground',
      )}
    >
      <li
        className="flex items-center gap-1.5 text-[12px] text-foreground"
        data-testid="checklist-step-base"
        title={`${STEP_LABELS.base} — ${statusText(steps.base.status)}`}
      >
        <StepMark status={steps.base.status} />
        <span>
          {STEP_LABELS.base}
          <span className="text-muted-foreground"> — {statusText(steps.base.status)}</span>
        </span>
      </li>

      <li
        className="flex items-center gap-1.5 text-[12px] text-foreground"
        data-testid="checklist-step-proof"
        title={`Prova de comportamento — ${statusText(steps.proof.status)}`}
      >
        <StepMark status={steps.proof.status} />
        <span>
          {STEP_LABELS.proof}
          <span className="text-muted-foreground"> — {statusText(steps.proof.status)}</span>
        </span>
      </li>

      <li
        className={cn(
          'flex items-center gap-1.5 text-[12px] text-foreground',
          steps.diff.locked && 'opacity-40 pointer-events-none',
        )}
        data-testid="checklist-step-diff"
      >
        {steps.diff.status === 'unavailable' ||
        steps.diff.status === 'loading' ||
        !interactiveDiff ? (
          <>
            <StepMark status={steps.diff.status} />
            <span>
              {STEP_LABELS.diff} — {statusText(steps.diff.status)}
              {shortCircuit ? <span className="text-muted-foreground"> — bloqueado</span> : null}
            </span>
          </>
        ) : (
          <button
            type="button"
            role="checkbox"
            aria-checked={diffReviewed}
            disabled={steps.diff.locked}
            onClick={() => onDiffReviewedChange(!diffReviewed)}
            data-testid="checklist-diff-reviewed"
            className="inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <StepMark status={diffReviewed ? 'done' : steps.diff.status} />
            <span>
              Diff revisado
              {shortCircuit ? <span className="text-muted-foreground"> — bloqueado</span> : null}
            </span>
          </button>
        )}
      </li>

      <li
        className="flex items-center gap-1.5 text-[12px] text-foreground"
        data-testid="checklist-step-pipeline"
        title={`${STEP_LABELS.pipeline} — ${statusText(steps.pipeline.status)}`}
      >
        <StepMark status={steps.pipeline.status} />
        <span>
          {STEP_LABELS.pipeline}
          <span className="text-muted-foreground"> — {statusText(steps.pipeline.status)}</span>
        </span>
      </li>
    </ul>
  );

  const primaryButton = (
    <DisabledTitleWrap disabled={primaryDisabled} title={primaryDisabledTitle}>
      <Button
        type="button"
        variant={primaryButtonVariant(primary.id)}
        size="sm"
        disabled={primaryDisabled}
        title={primaryDisabledTitle || undefined}
        onClick={() => onPrimaryAction(primary.id)}
        data-testid="checklist-primary-cta"
      >
        {primaryPending ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <PrimaryIcon id={primary.id} />
        )}
        {primary.label}
      </Button>
    </DisabledTitleWrap>
  );

  const otherOptions = (floating: boolean) =>
    otherActionIds.length > 0 ? (
      <div className={floating ? 'relative' : undefined} data-testid="checklist-other-options">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setOthersOpen((o) => !o)}
          className="text-muted-foreground"
          data-testid="checklist-other-options-toggle"
        >
          {othersOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          Outras opções
        </Button>
        {othersOpen && (
          <ul
            className={
              floating
                ? 'absolute right-0 top-full z-20 mt-1 min-w-56 rounded-md border bg-popover p-1 shadow-md'
                : 'mt-1.5 space-y-0.5'
            }
          >
            {otherActionIds.map((id) => (
              <li key={id}>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => onOtherAction(id)}
                  className="h-7 w-full justify-start px-2 text-[11px] font-normal"
                  data-testid={`checklist-other-${id}`}
                >
                  {id === 'open_clickup' ? <ExternalLink className="w-3 h-3" /> : null}
                  {OTHER_LABELS[id]}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    ) : null;

  if (layout === 'inline') {
    return (
      <div className="contents" data-testid="review-checklist" data-layout="inline">
        <div className="order-1 rounded-lg border bg-muted/30 p-3.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {stepsList({ interactiveDiff: true, orientation: 'row' })}
            <div className="ml-auto flex items-center gap-1.5 shrink-0">
              {primaryButton}
              {otherOptions(true)}
            </div>
          </div>
          {taskUrl ? (
            <a href={taskUrl} target="_blank" rel="noreferrer" className="sr-only">
              ClickUp
            </a>
          ) : null}
        </div>
        <div className="order-3">{comments}</div>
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
          className="cr-popover-up absolute bottom-full left-0 right-0 mb-2 z-30 rounded-lg border bg-card shadow-lg max-h-[min(62vh,520px)] flex flex-col overflow-hidden"
          data-testid="checklist-dock-panel"
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b bg-muted/30 shrink-0">
            <p className="text-[11px] font-medium text-foreground">Checklist</p>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setOpen(false)}
              data-testid="checklist-dock-close"
            >
              <X className="w-3.5 h-3.5" />
              Fechar
            </Button>
          </div>
          <div className="p-3 space-y-4 overflow-y-auto min-h-0">
            {stepsList({ interactiveDiff: false, orientation: 'stack' })}
            {comments}
            {otherOptions(false)}
          </div>
        </div>
      )}

      <div
        className="w-full rounded-lg border bg-muted/30 px-2.5 py-2 flex flex-wrap items-center gap-2"
        data-testid="checklist-dock-bar"
      >
        <Button
          type="button"
          variant={dockOpen ? 'secondary' : 'outline'}
          size="xs"
          onClick={() => setOpen(!dockOpen)}
          data-testid="checklist-dock-toggle"
          aria-expanded={dockOpen}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Checklist
          {pendingCount > 0 ? (
            <span className="text-[10px] font-normal text-status-qa">
              {pendingCount} pend.
            </span>
          ) : (
            <span className="text-[10px] font-normal text-status-approved">
              ok
            </span>
          )}
          {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </Button>

        <div className="flex flex-wrap items-center gap-1" data-testid="checklist-dock-pills">
          <DockPill label="Base" status={steps.base.status} testId="dock-pill-base" />
          <DockPill label="Prova" status={steps.proof.status} testId="dock-pill-proof" />
          <DockPill label="Diff" status={steps.diff.status} testId="dock-pill-diff" />
          <DockPill label="Pipeline" status={steps.pipeline.status} testId="dock-pill-pipeline" />
        </div>

        {steps.diff.status !== 'unavailable' &&
          steps.diff.status !== 'loading' &&
          !steps.diff.locked && (
            <button
              type="button"
              role="checkbox"
              aria-checked={diffReviewed}
              onClick={() => onDiffReviewedChange(!diffReviewed)}
              className="inline-flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer"
              data-testid="checklist-diff-reviewed"
            >
              <StepMark status={diffReviewed ? 'done' : steps.diff.status} />
              Diff revisado
            </button>
          )}

        <DisabledTitleWrap
          disabled={primaryDisabled}
          title={primaryDisabledTitle}
          className="ml-auto inline-flex"
        >
          <Button
            type="button"
            variant={primaryButtonVariant(primary.id)}
            size="sm"
            disabled={primaryDisabled}
            title={primaryDisabledTitle || undefined}
            onClick={() => onPrimaryAction(primary.id)}
            data-testid="checklist-primary-cta"
          >
            {primaryPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <PrimaryIcon id={primary.id} />
            )}
            {primary.label}
          </Button>
        </DisabledTitleWrap>
      </div>
    </div>
  );
};
