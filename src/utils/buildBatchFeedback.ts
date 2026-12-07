import type { CrActionEntry, CrActionType } from '../types/crAction';

export type BatchFeedbackMode = 'short' | 'detailed';

export interface BatchFeedbackTask {
  id: string;
  custom_id?: string | null;
  name?: string;
  url?: string;
  status?: { status?: string | null } | null;
  has_conflicts?: boolean;
  has_pipeline_failure?: boolean;
}

export interface BuildBatchFeedbackInput {
  tasks: BatchFeedbackTask[];
  actions: CrActionEntry[];
  mode?: BatchFeedbackMode;
  /** Ids / custom_ids na ordem em que os links foram colados. */
  refOrder?: string[];
}

const RELEVANT_ACTIONS = new Set<CrActionType>([
  'return_conflict',
  'return_pipeline',
  'devolver',
  'flush_return',
  'comment',
]);

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function taskUrl(task: BatchFeedbackTask): string {
  if (task.url) return task.url;
  return `https://app.clickup.com/t/3034181/${task.id}`;
}

export function formatFeedbackStatus(status: string | null | undefined): string {
  const raw = (status || '').trim();
  const key = normalize(raw);
  if (key === 'qa' || key === 'em homologacao qa') return 'QA';
  if (key === 'pendencia/correcao' || key === 'em correcao' || key === 'correcao') return 'Correção';
  if (key === 'code review' || key === 'code-review') return 'Code Review';
  if (key === 'em andamento') return 'Em andamento';
  if (
    key === 'finalizadas' ||
    key === 'finalizada' ||
    key === 'aprovado' ||
    key === 'aprovados' ||
    key === 'concluido'
  ) {
    return 'Aprovado';
  }
  if (!raw) return 'Sem status';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function cleanDetail(detail: string, mode: BatchFeedbackMode): string {
  const text = detail
    .replace(/\*\*CR\s*[—–-]\s*Devolver[^*]*\*\*/gi, '')
    .replace(/\*\*/g, '')
    .replace(/Motivo:\s*/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—:\s]+/, '')
    .trim();
  if (mode === 'short' && text.length > 80) {
    return `${text.slice(0, 79).trimEnd()}…`;
  }
  return text;
}

function expectedBranchHint(detail: string): string | undefined {
  const expected = detail.match(/esperado:\s*([^.]+)/i);
  if (expected?.[1]) return expected[1].trim();
  const branch = detail.match(/\b(pre-release|develop|release|[a-z]+-\d{2})\b/i);
  return branch?.[1];
}

function idsOf(task: BatchFeedbackTask): string[] {
  return [task.id, task.custom_id || ''].map((value) => value.toLowerCase()).filter(Boolean);
}

function latestRelevantAction(
  task: BatchFeedbackTask,
  actions: CrActionEntry[],
): CrActionEntry | undefined {
  const keys = new Set(idsOf(task));
  const matches = actions.filter((action) => {
    if (!RELEVANT_ACTIONS.has(action.action)) return false;
    const actionIds = [action.taskId, action.taskCustomId]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase());
    return actionIds.some((id) => keys.has(id));
  });
  matches.sort((a, b) => (a.timestamp < b.timestamp ? 1 : a.timestamp > b.timestamp ? -1 : 0));
  return matches[0];
}

function reasonFor(
  task: BatchFeedbackTask,
  action: CrActionEntry | undefined,
  mode: BatchFeedbackMode,
  statusLabel: string,
): string | undefined {
  if (!action) {
    if (statusLabel !== 'Correção') return undefined;
    if (task.has_conflicts) return 'conflito';
    if (task.has_pipeline_failure) return 'falha na esteira';
    return undefined;
  }
  if (action.action === 'return_conflict') return 'conflito';
  if (action.action === 'return_pipeline') return 'falha na esteira';

  if (action.action === 'devolver' || action.action === 'flush_return') {
    const reasonId = action.reasonId || '';
    if (reasonId === 'missing_proof') return 'sem prova na task';
    if (reasonId === 'mr_not_synced') return 'MR desatualizada';
    if (reasonId.includes('wrong_base') || reasonId.includes('feature_on_pre_release')) {
      if (mode === 'detailed' && action.detail) {
        const cleaned = cleanDetail(action.detail, 'detailed');
        const hint = expectedBranchHint(cleaned);
        if (hint && cleaned) return `base errada (${hint}) — ${cleaned}`;
        if (cleaned) return `base errada — ${cleaned}`;
      }
      return 'base errada';
    }
    if (action.detail) {
      const cleaned = cleanDetail(action.detail, mode);
      if (cleaned) return cleaned;
    }
    return undefined;
  }

  if (action.action === 'comment' && action.detail) {
    const cleaned = cleanDetail(action.detail, mode);
    if (cleaned) return cleaned;
  }
  return undefined;
}

function orderTasks(tasks: BatchFeedbackTask[], refOrder?: string[]): BatchFeedbackTask[] {
  if (!refOrder || refOrder.length === 0) return [...tasks];
  const remaining = [...tasks];
  const ordered: BatchFeedbackTask[] = [];
  for (const ref of refOrder) {
    const key = ref.toLowerCase();
    const index = remaining.findIndex((task) => idsOf(task).includes(key));
    if (index >= 0) {
      const [task] = remaining.splice(index, 1);
      if (task) ordered.push(task);
    }
  }
  return [...ordered, ...remaining];
}

function summarize(tasks: BatchFeedbackTask[]): string {
  const counts = new Map<string, number>();
  for (const task of tasks) {
    const label = formatFeedbackStatus(task.status?.status);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  const parts = [...counts.entries()].map(([label, count]) => `${count} ${label}`);
  const n = tasks.length;
  const head = n === 1 ? 'Finalizei a 1 tarefa' : `Finalizei as ${n} tarefas`;
  return parts.length > 0 ? `${head}: ${parts.join(', ')}` : head;
}

export function buildBatchFeedback(input: BuildBatchFeedbackInput): string {
  const mode = input.mode || 'short';
  const tasks = orderTasks(input.tasks || [], input.refOrder);
  if (tasks.length === 0) return '';

  const lines = tasks.map((task) => {
    const statusLabel = formatFeedbackStatus(task.status?.status);
    const reason = reasonFor(task, latestRelevantAction(task, input.actions || []), mode, statusLabel);
    const url = taskUrl(task);
    if (mode === 'detailed') {
      if (reason) return `${url} - ${statusLabel} — ${reason}`;
      const title = (task.name || '').trim();
      if (title) return `${url} - ${statusLabel} — ${title}`;
      return `${url} - ${statusLabel}`;
    }
    return reason ? `${url} - ${statusLabel} (${reason})` : `${url} - ${statusLabel}`;
  });

  if (mode === 'detailed') {
    return [summarize(tasks), ...lines].join('\n');
  }
  return lines.join('\n');
}
