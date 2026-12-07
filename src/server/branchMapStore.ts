import fs from 'fs';
import path from 'path';
import {
  DEFAULT_BRANCH_MAP_RULES,
  type BranchMapConfig,
  type BranchMapMatchType,
  type BranchMapMismatchKind,
  type BranchMapRule,
} from '../types/branchMap.js';

const MATCH_TYPES: BranchMapMatchType[] = ['prefix', 'regex', 'fallback'];
const MISMATCH_KINDS: BranchMapMismatchKind[] = [
  'homolog_wrong_base',
  'feature_on_pre_release',
  'feature_wrong_base',
  'antecipar_wrong_base',
];

export function resolveBranchMapStorePath(
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  const configured = (env.CR_BRANCH_MAP_STORE || '').trim();
  if (configured) return configured;
  return path.join(cwd, '.data', 'branch-map.json');
}

function defaultConfig(): BranchMapConfig {
  return {
    rules: DEFAULT_BRANCH_MAP_RULES.map((rule) => ({ ...rule, branches: [...rule.branches] })),
    updatedAt: '2026-12-02T00:00:00.000Z',
    sourceNote: 'Mapa vigente (02/12/2026)',
  };
}

export function isBranchMapRule(value: unknown): value is BranchMapRule {
  if (!value || typeof value !== 'object') return false;
  const rule = value as BranchMapRule;
  if (typeof rule.id !== 'string' || !rule.id) return false;
  if (typeof rule.label !== 'string') return false;
  if (!MATCH_TYPES.includes(rule.matchType)) return false;
  if (typeof rule.pattern !== 'string') return false;
  if (!Array.isArray(rule.branches) || !rule.branches.every((branch) => typeof branch === 'string')) {
    return false;
  }
  if (!MISMATCH_KINDS.includes(rule.mismatchKind)) return false;
  if (rule.note !== undefined && typeof rule.note !== 'string') return false;
  if (rule.frozen !== undefined && typeof rule.frozen !== 'boolean') return false;
  return true;
}

function ensureDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function loadBranchMap(storePath: string = resolveBranchMapStorePath()): BranchMapConfig {
  if (!fs.existsSync(storePath)) return defaultConfig();
  try {
    const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8')) as {
      rules?: unknown;
      updatedAt?: unknown;
      sourceNote?: unknown;
    };
    if (!Array.isArray(parsed.rules) || !parsed.rules.every(isBranchMapRule) || parsed.rules.length === 0) {
      return defaultConfig();
    }
    return {
      rules: parsed.rules,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      sourceNote: typeof parsed.sourceNote === 'string' ? parsed.sourceNote : undefined,
    };
  } catch {
    return defaultConfig();
  }
}

export function saveBranchMap(
  input: { rules: BranchMapRule[]; sourceNote?: string },
  options: { storePath?: string; now?: Date } = {},
): BranchMapConfig {
  const storePath = options.storePath || resolveBranchMapStorePath();
  const config: BranchMapConfig = {
    rules: input.rules,
    updatedAt: (options.now || new Date()).toISOString(),
    sourceNote: input.sourceNote,
  };
  ensureDir(storePath);
  fs.writeFileSync(storePath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return config;
}

export function resetBranchMap(storePath: string = resolveBranchMapStorePath()): BranchMapConfig {
  if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
  return defaultConfig();
}
