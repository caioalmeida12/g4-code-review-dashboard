export type ExpectedTarget = 'pre-release' | 'develop' | 'frozen';

export type BaseMismatchReason =
  | 'homolog_wrong_base'
  | 'feature_on_pre_release'
  | 'feature_wrong_base'
  | 'frozen_on_pre_release'
  | 'frozen_invalid';

export interface HomologVersion {
  major: number;
  minor: number;
  patch?: number;
}

const HOMOLOG_TITLE_RE =
  /\[Homologa[cç][aã]o em [Mm]assa\s+(\d+)\.(\d+)(?:\.(\d+))?\]/i;

const CUTOFF = { major: 26, minor: 9 };

const EXPECTED_LABEL: Record<ExpectedTarget, string> = {
  'pre-release': 'pre-release',
  develop: 'develop',
  frozen: '(nenhuma base ativa — Homolog <26.9 congelada)',
};

const MISMATCH_LABEL: Record<BaseMismatchReason, string> = {
  homolog_wrong_base: 'Homologação ≥26.9 deve mirar pre-release',
  feature_on_pre_release: 'Feature/genérico não pode mirar pre-release',
  feature_wrong_base: 'Feature/genérico deve mirar develop (migrar main/master/mensal)',
  frozen_on_pre_release: 'Homologação <26.9 não deve estar em pre-release',
  frozen_invalid: 'Homologação <26.9 está congelada (legado junho-26 e anteriores)',
};

function compareVersion(a: HomologVersion, b: { major: number; minor: number }): number {
  if (a.major !== b.major) return a.major - b.major;
  return a.minor - b.minor;
}

export function parseHomologVersion(title: string): HomologVersion | null {
  const match = title.match(HOMOLOG_TITLE_RE);
  if (!match) return null;
  const version: HomologVersion = {
    major: Number(match[1]),
    minor: Number(match[2]),
  };
  if (match[3] !== undefined) version.patch = Number(match[3]);
  return version;
}

export function classifyExpectedTarget(title: string): ExpectedTarget {
  const ver = parseHomologVersion(title);
  if (!ver) return 'develop';
  if (compareVersion(ver, CUTOFF) >= 0) return 'pre-release';
  return 'frozen';
}

/**
 * Retorna motivo de mismatch ou null se a base do MR está correta
 * (ou se Homolog frozen não deveria estar em nenhuma base ativa — frozen_invalid).
 */
export function classifyBaseMismatch(
  title: string,
  targetBranch: string,
): BaseMismatchReason | null {
  const expected = classifyExpectedTarget(title);
  const target = (targetBranch || '').trim();

  if (expected === 'pre-release') {
    if (target !== 'pre-release') return 'homolog_wrong_base';
    return null;
  }

  if (expected === 'develop') {
    if (target === 'develop') return null;
    if (target === 'pre-release') return 'feature_on_pre_release';
    return 'feature_wrong_base';
  }

  // frozen: Homolog < 26.9 — inválido em qualquer base ativa; motivo específico se em pre-release
  if (target === 'pre-release') return 'frozen_on_pre_release';
  return 'frozen_invalid';
}

export function isBaseOk(title: string, targetBranch: string): boolean {
  return classifyBaseMismatch(title, targetBranch) === null;
}

/** Copy legível para banner / tooltips do CR WEB. */
export function describeBaseMismatch(
  reason: BaseMismatchReason,
  title: string,
  actualTarget: string,
): string {
  const expected = classifyExpectedTarget(title);
  const expectedLabel = EXPECTED_LABEL[expected];
  const actual = (actualTarget || '').trim() || '(vazio)';
  return `${MISMATCH_LABEL[reason]}. Esperado: ${expectedLabel}. Atual: ${actual}.`;
}
