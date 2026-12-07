export type BranchMapMatchType = 'prefix' | 'regex' | 'fallback';

/** Mesmos motivos de `BaseMismatchReason` em `baseClassification`. */
export type BranchMapMismatchKind =
  | 'homolog_wrong_base'
  | 'feature_on_pre_release'
  | 'feature_wrong_base'
  | 'antecipar_wrong_base';

export interface BranchMapRule {
  id: string;
  label: string;
  matchType: BranchMapMatchType;
  /** Ex.: "[Antecipar 26.7]", "[Homologação em massa]". Vazio quando fallback. */
  pattern: string;
  /** Branches permitidas (ex.: ["julho-26", "release"]). */
  branches: string[];
  mismatchKind: BranchMapMismatchKind;
  note?: string;
  /** Marca visual de atenção / encerrando / congelada */
  frozen?: boolean;
}

export interface BranchMapConfig {
  rules: BranchMapRule[];
  updatedAt: string;
  sourceNote?: string;
}

export const HOMOLOG_MASSA_PATTERN =
  '\\[Homologa[cç][aã]o em [Mm]assa(?:\\s+\\d+\\.\\d+(?:\\.\\d+)?)?\\]';

export const HOMOLOG_PRODUCAO_PATTERN =
  '\\[Homologa[cç][aã]o (?:em )?[Pp]rodu[cç][aã]o';

export const PRE_RELEASE_PATTERN = '\\[Pr[eé][-\\s]?release\\]';

/** Mapa vigente em 02/12/2026. */
export const DEFAULT_BRANCH_MAP_RULES: BranchMapRule[] = [
  {
    id: 'homolog-massa',
    label: '[Homologação em massa]',
    matchType: 'regex',
    pattern: HOMOLOG_MASSA_PATTERN,
    branches: ['pre-release'],
    mismatchKind: 'homolog_wrong_base',
  },
  {
    id: 'homolog-producao',
    label: '[Homologação produção]',
    matchType: 'regex',
    pattern: HOMOLOG_PRODUCAO_PATTERN,
    branches: ['pre-release'],
    mismatchKind: 'homolog_wrong_base',
  },
  {
    id: 'pre-release',
    label: '[Pre-release]',
    matchType: 'regex',
    pattern: PRE_RELEASE_PATTERN,
    branches: ['pre-release'],
    mismatchKind: 'homolog_wrong_base',
    note: 'Bugs encontrados na pre-release',
  },
  {
    id: 'antecipar-26-6',
    label: '[Antecipar 26.6]',
    matchType: 'prefix',
    pattern: '[Antecipar 26.6]',
    branches: ['junho-26', 'julho-26', 'release'],
    mismatchKind: 'antecipar_wrong_base',
    note: 'Essa não é pra ter mais nada',
    frozen: true,
  },
  {
    id: 'antecipar-26-7',
    label: '[Antecipar 26.7]',
    matchType: 'prefix',
    pattern: '[Antecipar 26.7]',
    branches: ['julho-26', 'release'],
    mismatchKind: 'antecipar_wrong_base',
  },
  {
    id: 'antecipar-26-9',
    label: '[Antecipar 26.9]',
    matchType: 'prefix',
    pattern: '[Antecipar 26.9]',
    branches: ['release'],
    mismatchKind: 'antecipar_wrong_base',
  },
  {
    id: 'develop',
    label: '[Develop]',
    matchType: 'prefix',
    pattern: '[Develop]',
    branches: ['develop'],
    mismatchKind: 'feature_wrong_base',
    note: 'Bugs encontrados na develop',
  },
  {
    id: 'sprint',
    label: 'Sprint normal (sem prefixos)',
    matchType: 'fallback',
    pattern: '',
    branches: ['develop'],
    mismatchKind: 'feature_wrong_base',
  },
];
