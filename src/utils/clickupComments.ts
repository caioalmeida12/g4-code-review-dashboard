export interface ClickUpCommentPreview {
  id: string;
  text: string;
  date: string | null;
  user: string | null;
}

const MAX_COMMENTS = 15;
const MAX_TEXT_LEN = 400;

function extractCommentText(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '';
  const c = raw as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof c.comment_text === 'string') parts.push(c.comment_text);
  if (typeof c.text === 'string') parts.push(c.text);
  if (Array.isArray(c.comment)) {
    for (const item of c.comment) {
      if (typeof item === 'string') {
        parts.push(item);
      } else if (item && typeof item === 'object') {
        const obj = item as { text?: string };
        if (obj.text) parts.push(obj.text);
      }
    }
  }
  return parts.join('\n').trim();
}

function truncate(text: string, max = MAX_TEXT_LEN): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

/**
 * Normaliza resposta ClickUp GET /task/:id/comment para preview no CR WEB.
 */
export function normalizeClickUpComments(payload: unknown): ClickUpCommentPreview[] {
  const root = payload as { comments?: unknown } | unknown[] | null;
  const list = Array.isArray(root)
    ? root
    : Array.isArray((root as { comments?: unknown })?.comments)
      ? ((root as { comments: unknown[] }).comments)
      : [];

  const mapped: ClickUpCommentPreview[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    const text = truncate(extractCommentText(c));
    if (!text) continue;
    const userObj = c.user as { username?: string; email?: string } | undefined;
    mapped.push({
      id: String(c.id ?? mapped.length),
      text,
      date: typeof c.date === 'string' ? c.date : null,
      user: userObj?.username || userObj?.email || null,
    });
  }

  return mapped.slice(0, MAX_COMMENTS);
}
