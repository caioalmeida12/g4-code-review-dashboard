const CLICKUP_TASK_URL_RE =
  /https?:\/\/(?:app\.)?clickup\.com\/t\/([^\s,?&#]+(?:\/[^\s,?&#]+)?)/gi;

/** Token que parece id interno/custom do ClickUp (mistura letra+dígito). */
const RAW_TASK_REF_RE = /^[a-z0-9][a-z0-9_-]{4,}$/i;

function looksLikeRawTaskRef(token: string): boolean {
  if (!RAW_TASK_REF_RE.test(token)) return false;
  return /[a-z]/i.test(token) && /\d/.test(token);
}

function extractIdFromClickUpPath(pathAfterT: string): string | null {
  const cleaned = pathAfterT.replace(/[?&#].*$/, '').replace(/\/+$/, '');
  if (!cleaned) return null;
  const segments = cleaned.split('/').filter(Boolean);
  const taskId = segments[segments.length - 1];
  if (!taskId || /^\d+$/.test(taskId)) return null;
  return taskId;
}

function pushUnique(refs: string[], seen: Set<string>, value: string): void {
  const id = value.trim();
  if (!id || seen.has(id)) return;
  seen.add(id);
  refs.push(id);
}

/**
 * Extrai ids de tarefa a partir de links ClickUp e/ou ids crus no texto.
 * Dedupe preservando ordem de aparição.
 */
export function parseClickUpTaskRefs(text: string): string[] {
  if (!text?.trim()) return [];

  const refs: string[] = [];
  const seen = new Set<string>();
  const urlMatches: Array<{ start: number; end: number; id: string }> = [];

  CLICKUP_TASK_URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CLICKUP_TASK_URL_RE.exec(text)) !== null) {
    const id = extractIdFromClickUpPath(match[1] || '');
    if (!id) continue;
    urlMatches.push({ start: match.index, end: match.index + match[0].length, id });
  }

  type Span = { start: number; end: number; id: string };
  const spans: Span[] = [...urlMatches];

  const isInsideUrl = (index: number) =>
    urlMatches.some((range) => index >= range.start && index < range.end);

  const tokenRe = /[^\s,]+/g;
  let tokenMatch: RegExpExecArray | null;
  while ((tokenMatch = tokenRe.exec(text)) !== null) {
    if (isInsideUrl(tokenMatch.index)) continue;
    const token = tokenMatch[0].replace(/[.?!:;]+$/g, '');
    if (looksLikeRawTaskRef(token)) {
      spans.push({
        start: tokenMatch.index,
        end: tokenMatch.index + tokenMatch[0].length,
        id: token,
      });
    }
  }

  spans
    .sort((a, b) => a.start - b.start)
    .forEach((span) => pushUnique(refs, seen, span.id));

  return refs;
}

export function hasClickUpTaskUrl(text: string): boolean {
  if (!text?.trim()) return false;
  CLICKUP_TASK_URL_RE.lastIndex = 0;
  return CLICKUP_TASK_URL_RE.test(text);
}

export interface NormalizedClickUpSearch {
  refs: string[];
  searchValue: string;
  isClickUpPaste: boolean;
}

/**
 * Normaliza input da barra de busca quando o usuário cola links ClickUp.
 * Links → searchValue vira ids separados por espaço; busca textual permanece intacta.
 */
export function normalizeSearchFromClickUpInput(text: string): NormalizedClickUpSearch {
  const refs = parseClickUpTaskRefs(text);
  const isClickUpPaste = hasClickUpTaskUrl(text);

  if (isClickUpPaste && refs.length > 0) {
    return {
      refs,
      searchValue: refs.join(' '),
      isClickUpPaste: true,
    };
  }

  return {
    refs,
    searchValue: text,
    isClickUpPaste: false,
  };
}
