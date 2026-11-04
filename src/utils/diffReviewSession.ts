/** Atestados de diff revisado na sessão (por task + MR iid). */

const reviewedKeys = new Set<string>();

function key(taskId: string, mrIid: number): string {
  return `${taskId}:${mrIid}`;
}

export function setDiffReviewedInSession(
  taskId: string,
  mrIid: number,
  reviewed: boolean,
): void {
  if (!taskId || !Number.isFinite(mrIid)) return;
  const k = key(taskId, mrIid);
  if (reviewed) reviewedKeys.add(k);
  else reviewedKeys.delete(k);
}

export function isDiffReviewedInSession(taskId: string, mrIid: number): boolean {
  if (!taskId || !Number.isFinite(mrIid)) return false;
  return reviewedKeys.has(key(taskId, mrIid));
}

export function areAllMrsDiffReviewedInSession(
  taskId: string,
  mrIids: number[],
): boolean {
  if (!taskId || mrIids.length === 0) return false;
  return mrIids.every((iid) => isDiffReviewedInSession(taskId, iid));
}

export function clearDiffReviewSession(): void {
  reviewedKeys.clear();
}
