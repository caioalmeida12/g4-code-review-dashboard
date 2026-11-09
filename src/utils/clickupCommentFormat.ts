/**
 * Converte markdown leve (**bold**, _italic_, `code`) para ops do ClickUp.
 * @see https://developer.clickup.com/docs/comment-formatting
 */

export interface ClickUpCommentOp {
  text: string;
  attributes: Record<string, unknown>;
}

const TOKEN_RE = /(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`|\n)/g;

function pushPlain(ops: ClickUpCommentOp[], text: string): void {
  if (!text) return;
  ops.push({ text, attributes: {} });
}

export function markdownLiteToClickUpOps(input: string): ClickUpCommentOp[] {
  const source = input || '';
  const ops: ClickUpCommentOp[] = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > last) pushPlain(ops, source.slice(last, idx));
    const token = match[0];
    if (token === '\n') {
      ops.push({ text: '\n', attributes: {} });
    } else if (token.startsWith('**') && token.endsWith('**')) {
      ops.push({ text: token.slice(2, -2), attributes: { bold: true } });
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      ops.push({ text: token.slice(1, -1), attributes: { italic: true } });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      ops.push({ text: token.slice(1, -1), attributes: { code: true } });
    } else {
      pushPlain(ops, token);
    }
    last = idx + token.length;
  }
  if (last < source.length) pushPlain(ops, source.slice(last));
  if (ops.length === 0) pushPlain(ops, source || ' ');
  return ops;
}

export function buildClickUpCommentPayload(
  text: string,
  notifyAll = true,
): { comment: ClickUpCommentOp[]; notify_all: boolean } {
  return {
    comment: markdownLiteToClickUpOps(text),
    notify_all: notifyAll,
  };
}
