import { isFlexPlatformMr } from './mrUtils';
import type { GitLabMR } from '../types/mr';

export type CrModel = 'new' | 'old';

type TagLike = string | { name?: string };

const LEGACY_TAG_PATTERNS = [
  /^cr-front-end-/,
  /^cr-front-ok$/,
  /^cr-frontend-ok$/,
  /^front-end-ok$/,
  /^cr-back-end-/,
  /^cr-back-ok$/,
  /^cr-backend-ok$/,
  /^back-end-ok$/,
];

function normalizeTag(tag: TagLike): string {
  if (typeof tag === 'string') return tag.toLowerCase().trim();
  return (tag.name || '').toLowerCase().trim();
}

function isLegacyCrTag(tag: string): boolean {
  return LEGACY_TAG_PATTERNS.some((re) => re.test(tag));
}

/**
 * Detector de modelo CR: qualquer sinal FE/BE → antigo; caso contrário → novo.
 * Na dúvida (misto) → antigo.
 */
export function detectCrModel(tags: TagLike[] | undefined | null): CrModel {
  const normalized = (tags || []).map(normalizeTag).filter(Boolean);
  if (normalized.some(isLegacyCrTag)) return 'old';
  return 'new';
}

/**
 * Modelo efetivo para CTA/gates: MR do flex-platform → sempre novo (CR mergeia),
 * mesmo com tags FE/BE legadas. Repos separados seguem `detectCrModel`.
 */
export function resolveEffectiveCrModel(
  tags: TagLike[] | undefined | null,
  mrs?: Array<Partial<GitLabMR>> | null,
): CrModel {
  if ((mrs || []).some((mr) => isFlexPlatformMr(mr))) return 'new';
  return detectCrModel(tags);
}
