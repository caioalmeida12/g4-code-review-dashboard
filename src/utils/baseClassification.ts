export type TaskLane =
  | 'homolog_massa'
  | 'antecipar_26_6'
  | 'antecipar_26_7'
  | 'homolog_producao'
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

const ANTECIPAR_RE = /\[Antecipar\s+(\d+)\.(\d+)(?:\.(\d+))?\]/i;

const MISMATCH_LABEL: Record<BaseMismatchReason, string> = {
  homolog_wrong_base: 'Homologação em Massa deve mirar pre-release',
  feature_on_pre_release: 'Sprint/genérico não pode mirar pre-release',
  feature_wrong_base: 'Sprint/genérico deve mirar develop (migrar main/master/mensal)',
  antecipar_wrong_base: 'Antecipar fora das bases do mapa (26.6/26.7)',
};

export function classifyTaskLane(title: string): TaskLane {
  if (HOMOLOG_MASSA_RE.test(title)) return 'homolog_massa';
  if (HOMOLOG_PRODUCAO_RE.test(title)) return 'homolog_producao';
  const ant = title.match(ANTECIPAR_RE);
  if (ant) {
    const major = Number(ant[1]);
    const minor = Number(ant[2]);
    if (major === 26 && minor === 6) return 'antecipar_26_6';
    if (major === 26 && minor === 7) return 'antecipar_26_7';
    return 'antecipar_other';
  }
  return 'sprint';
}

/** Bases permitidas, ou `null` quando a política pede pergunta humana. */
export function allowedTargets(title: string): string[] | null {
  switch (classifyTaskLane(title)) {
    case 'homolog_massa':
      return ['pre-release'];
    case 'antecipar_26_6':
      return ['junho-26', 'julho-26', 'pre-release'];
    case 'antecipar_26_7':
      return ['julho-26', 'pre-release'];
    case 'homolog_producao':
    case 'antecipar_other':
      return null;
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
 * (ou se a lane é ask — Homologação Produção / Antecipar ≠ 26.6/26.7).
 */
export function classifyBaseMismatch(
  title: string,
  targetBranch: string,
): BaseMismatchReason | null {
  const allowed = allowedTargets(title);
  const target = (targetBranch || '').trim();
  if (!allowed) return null;
  if (allowed.includes(target)) return null;

  const lane = classifyTaskLane(title);
  if (lane === 'homolog_massa') return 'homolog_wrong_base';
  if (lane === 'sprint') {
    if (target === 'pre-release') return 'feature_on_pre_release';
    return 'feature_wrong_base';
  }
  if (lane === 'antecipar_26_6' || lane === 'antecipar_26_7') {
    return 'antecipar_wrong_base';
  }
  return null;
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
    source_branch?: string | null;
    target_branch?: string | null;
    project_path?: string | null;
  }>,
): WrongBaseBranch[] {
  const expectedTarget = classifyExpectedTarget(taskTitle);
  return mrs
    .filter((mr) => classifyBaseMismatch(taskTitle, mr.target_branch || '') !== null)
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
