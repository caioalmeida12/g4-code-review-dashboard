export type TaskLane =
  | 'homolog_massa'
  | 'homolog_producao'
  | 'pre_release_bug'
  | 'develop_bug'
  | 'antecipar_26_6'
  | 'antecipar_26_7'
  | 'antecipar_26_9'
  | 'antecipar_other'
  | 'sprint';

/** Rótulo das bases esperadas (uma ou várias unidas por " | "). `ask` = não automatizar. */
export type ExpectedTarget = string;

export type BaseMismatchReason =
  | 'homolog_wrong_base'
  | 'feature_on_pre_release'
  | 'feature_wrong_base'
  | 'antecipar_wrong_base';

export interface HomologVersion {
  major: number;
  minor: number;
  patch?: number;
}

const HOMOLOG_MASSA_RE =
  /\[Homologa[cç][aã]o em [Mm]assa(?:\s+(\d+)\.(\d+)(?:\.(\d+))?)?\]/i;

const HOMOLOG_PRODUCAO_RE =
  /\[Homologa[cç][aã]o (?:em )?[Pp]rodu[cç][aã]o/i;

const PRE_RELEASE_RE = /\[Pr[eé][-\s]?release\]/i;

const DEVELOP_RE = /\[Develop\]/i;

const ANTECIPAR_RE = /\[Antecipar\s+(\d+)\.(\d+)(?:\.(\d+))?\]/i;

/** Título convencional (`revert:` / `Revert "…"`) ou source com segmento `revert`. */
const REVERT_TITLE_RE = /^revert\b/i;
const REVERT_SOURCE_RE = /(^|[/-])revert([/-]|$)/i;

export interface MrBaseHint {
  title?: string | null;
  source_branch?: string | null;
  project_path?: string | null;
  web_url?: string | null;
}

/**
 * Mapa de bases (ADR 032/033) vale só para o monorepo pai.
 * Repos separados (modelo antigo) nascem em master/main — não devolver.
 * Só isenta com `project_path` explícito (sem path → aplica o mapa).
 */
function isIdentifiedNonFlexPlatformMr(mr: MrBaseHint | null | undefined): boolean {
  if (!mr) return false;
  const path = String(mr.project_path || '')
    .toLowerCase()
    .replace(/\\/g, '/');
  if (!path) return false;
  return !(path === 'flex-platform' || path.endsWith('/flex-platform'));
}

/** MR que desfaz um commit. A base justa é a branch que recebeu o commit, não a lane da task. */
export function isRevertMr(mr: MrBaseHint | null | undefined): boolean {
  if (!mr) return false;
  if (REVERT_TITLE_RE.test((mr.title || '').trim())) return true;
  return REVERT_SOURCE_RE.test((mr.source_branch || '').trim());
}

const MISMATCH_LABEL: Record<BaseMismatchReason, string> = {
  homolog_wrong_base: 'Homologação / [Pre-release] deve mirar pre-release',
  feature_on_pre_release: 'Sprint / [Develop] não pode mirar pre-release',
  feature_wrong_base: 'Sprint / [Develop] deve mirar develop (migrar main/master/mensal)',
  antecipar_wrong_base: 'Antecipar fora das bases do mapa (26.6/26.7/26.9)',
};

export function classifyTaskLane(title: string): TaskLane {
  if (HOMOLOG_MASSA_RE.test(title)) return 'homolog_massa';
  if (HOMOLOG_PRODUCAO_RE.test(title)) return 'homolog_producao';
  if (PRE_RELEASE_RE.test(title)) return 'pre_release_bug';
  const ant = title.match(ANTECIPAR_RE);
  if (ant) {
    const major = Number(ant[1]);
    const minor = Number(ant[2]);
    if (major === 26 && minor === 6) return 'antecipar_26_6';
    if (major === 26 && minor === 7) return 'antecipar_26_7';
    if (major === 26 && minor === 9) return 'antecipar_26_9';
    return 'antecipar_other';
  }
  if (DEVELOP_RE.test(title)) return 'develop_bug';
  return 'sprint';
}

/** Bases permitidas, ou `null` quando a política pede pergunta humana. */
export function allowedTargets(title: string): string[] | null {
  switch (classifyTaskLane(title)) {
    case 'homolog_massa':
    case 'homolog_producao':
    case 'pre_release_bug':
      return ['pre-release'];
    case 'antecipar_26_6':
      return ['junho-26', 'julho-26', 'release'];
    case 'antecipar_26_7':
      return ['julho-26', 'release'];
    case 'antecipar_26_9':
      return ['release'];
    case 'antecipar_other':
      return null;
    case 'develop_bug':
    case 'sprint':
      return ['develop'];
    default:
      return ['develop'];
  }
}

export function parseHomologVersion(title: string): HomologVersion | null {
  const match = title.match(HOMOLOG_MASSA_RE);
  if (!match || match[1] === undefined || match[2] === undefined) return null;
  const version: HomologVersion = {
    major: Number(match[1]),
    minor: Number(match[2]),
  };
  if (match[3] !== undefined) version.patch = Number(match[3]);
  return version;
}

export function classifyExpectedTarget(title: string): ExpectedTarget {
  const allowed = allowedTargets(title);
  if (!allowed) return 'ask';
  if (allowed.length === 1) return allowed[0];
  return allowed.join(' | ');
}

/**
 * Retorna motivo de mismatch ou null se a base do MR está correta
 * (ou se a lane é ask — Antecipar ≠ 26.6/26.7/26.9).
 *
 * Revert que mira `develop` é base correta: desfaz o que entrou em `develop`,
 * mesmo com a task em Homologação, `[Pre-release]` ou Antecipar.
 */
export function classifyBaseMismatch(
  title: string,
  targetBranch: string,
  mr?: MrBaseHint | null,
): BaseMismatchReason | null {
  if (isIdentifiedNonFlexPlatformMr(mr)) return null;
  const allowed = allowedTargets(title);
  const target = (targetBranch || '').trim();
  if (target === 'develop' && isRevertMr(mr)) return null;
  if (!allowed) return null;
  if (allowed.includes(target)) return null;

  const lane = classifyTaskLane(title);
  if (
    lane === 'homolog_massa' ||
    lane === 'homolog_producao' ||
    lane === 'pre_release_bug'
  ) {
    return 'homolog_wrong_base';
  }
  if (lane === 'sprint' || lane === 'develop_bug') {
    if (target === 'pre-release') return 'feature_on_pre_release';
    return 'feature_wrong_base';
  }
  if (
    lane === 'antecipar_26_6' ||
    lane === 'antecipar_26_7' ||
    lane === 'antecipar_26_9'
  ) {
    return 'antecipar_wrong_base';
  }
  return null;
}

export function isBaseOk(
  title: string,
  targetBranch: string,
  mr?: MrBaseHint | null,
): boolean {
  return classifyBaseMismatch(title, targetBranch, mr) === null;
}

/** Copy legível para banner / tooltips do CR WEB. */
export function describeBaseMismatch(
  reason: BaseMismatchReason,
  title: string,
  actualTarget: string,
): string {
  const expectedLabel = classifyExpectedTarget(title);
  const actual = (actualTarget || '').trim() || '(vazio)';
  return `${MISMATCH_LABEL[reason]}. Esperado: ${expectedLabel}. Atual: ${actual}.`;
}

export interface WrongBaseBranch {
  mrIid: number;
  sourceBranch: string;
  targetBranch: string;
  /** Rótulo da base esperada (ex.: pre-release, develop, junho-26 | julho-26 | pre-release). */
  expectedTarget: string;
  projectPath?: string;
}

/** Lista MRs cuja target não bate com a política da task. */
export function listWrongBaseBranches(
  taskTitle: string,
  mrs: Array<{
    iid: number;
    title?: string | null;
    source_branch?: string | null;
    target_branch?: string | null;
    project_path?: string | null;
  }>,
): WrongBaseBranch[] {
  const expectedTarget = classifyExpectedTarget(taskTitle);
  return mrs
    .filter(
      (mr) =>
        classifyBaseMismatch(taskTitle, mr.target_branch || '', mr) !== null,
    )
    .map((mr) => ({
      mrIid: mr.iid,
      sourceBranch: (mr.source_branch || '').trim(),
      targetBranch: (mr.target_branch || '').trim() || '(vazio)',
      expectedTarget,
      projectPath: mr.project_path || undefined,
    }));
}

export function expectedTargetLabel(taskTitle: string): string {
  return classifyExpectedTarget(taskTitle);
}
