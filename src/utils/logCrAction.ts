import type { CrActionInput, CrActionEntry } from '../types/crAction';

function getApiBaseUrl(): string {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null') {
    return window.location.origin;
  }
  return '';
}

/** Registra uma ação de alto nível feita no CR Web (best-effort; não quebra o fluxo). */
export async function logCrAction(input: CrActionInput): Promise<CrActionEntry | null> {
  try {
    const baseUrl = getApiBaseUrl();
    const response = await fetch(`${baseUrl}/api/cr-actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { entry?: CrActionEntry };
    return data.entry || null;
  } catch {
    return null;
  }
}
