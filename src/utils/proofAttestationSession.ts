/** Atestados de prova na sessão do browser (não persiste em localStorage). */

const attestedTaskIds = new Set<string>();

export function setProofAttestedInSession(taskId: string, attested: boolean): void {
  if (!taskId) return;
  if (attested) attestedTaskIds.add(taskId);
  else attestedTaskIds.delete(taskId);
}

export function isProofAttestedInSession(taskId: string): boolean {
  return Boolean(taskId) && attestedTaskIds.has(taskId);
}

export function clearProofAttestationSession(): void {
  attestedTaskIds.clear();
}
