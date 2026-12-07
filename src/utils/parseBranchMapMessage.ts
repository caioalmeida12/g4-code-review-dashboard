import {
  HOMOLOG_MASSA_PATTERN,
  HOMOLOG_PRODUCAO_PATTERN,
  PRE_RELEASE_PATTERN,
  type BranchMapRule,
} from '../types/branchMap';
import type { BaseMismatchReason } from './baseClassification';
import { normalizeBranchMapText } from './branchMapMatch';

const BRANCH_RE = /\b(pre-release|develop|release|[a-z]{3,12}-\d{2})(?:\/flex-platform)?\b/g;

function findBranches(text: string): string[] {
  const source = normalizeBranchMapText(text).replace(/\/flex-platform/g, '');
  const found: string[] = [];
  BRANCH_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(BRANCH_RE.source, 'g');
  while ((match = re.exec(source)) !== null) {
    const branch = match[1];
    if (branch && !found.includes(branch)) found.push(branch);
  }
  return found;
}

function isFrozenLine(line: string): boolean {
  const normalized = normalizeBranchMapText(line);
  return (
    normalized.includes('nao e pra ter mais nada') ||
    normalized.includes('encerrad') ||
    normalized.includes('congelad')
  );
}

function isFallbackLine(line: string): boolean {
  const normalized = normalizeBranchMapText(line);
  return (
    normalized.startsWith('sprint normal') ||
    normalized.startsWith('outros') ||
    normalized.includes('sem esses prefixos')
  );
}

function mismatchForLabel(label: string): BaseMismatchReason {
  const normalized = normalizeBranchMapText(label);
  if (normalized.includes('antecipar')) return 'antecipar_wrong_base';
  if (
    normalized.includes('homolog') ||
    normalized.includes('pre-release') ||
    normalized.includes('pre release')
  ) {
    return 'homolog_wrong_base';
  }
  return 'feature_wrong_base';
}

function patternForLabel(label: string, fallback: boolean): Pick<BranchMapRule, 'matchType' | 'pattern'> {
  if (fallback) return { matchType: 'fallback', pattern: '' };
  const normalized = normalizeBranchMapText(label);
  if (normalized.includes('homolog') && normalized.includes('massa')) {
    return { matchType: 'regex', pattern: HOMOLOG_MASSA_PATTERN };
  }
  if (normalized.includes('homolog')) {
    return { matchType: 'regex', pattern: HOMOLOG_PRODUCAO_PATTERN };
  }
  if (normalized.includes('pre-release') || normalized.includes('pre release')) {
    return { matchType: 'regex', pattern: PRE_RELEASE_PATTERN };
  }
  if (normalized.includes('antecipar')) {
    const version = label.match(/(\d+\.\d+(?:\.\d+)?)/);
    return {
      matchType: 'prefix',
      pattern: version ? `[Antecipar ${version[1]}]` : `[${label.replace(/^\[|\]$/g, '')}]`,
    };
  }
  if (normalized === 'develop' || normalized.startsWith('develop')) {
    return { matchType: 'prefix', pattern: '[Develop]' };
  }
  const inner = label.replace(/^\[|\]$/g, '').trim();
  return { matchType: 'prefix', pattern: `[${inner}]` };
}

function displayLabel(rawLabel: string, fallback: boolean, line: string): string {
  if (fallback) {
    return normalizeBranchMapText(line).startsWith('outros')
      ? 'Outros'
      : 'Sprint normal (sem prefixos)';
  }
  const normalized = normalizeBranchMapText(rawLabel);
  if (normalized.includes('antecipar')) {
    const version = rawLabel.match(/(\d+\.\d+(?:\.\d+)?)/);
    return version ? `[Antecipar ${version[1]}]` : `[${rawLabel.replace(/^\[|\]$/g, '').trim()}]`;
  }
  if (normalized.includes('homolog') && normalized.includes('massa')) return '[Homologação em massa]';
  if (normalized.includes('homolog')) return '[Homologação produção]';
  if (normalized.includes('pre-release') || normalized.includes('pre release')) return '[Pre-release]';
  if (normalized === 'develop' || normalized.startsWith('develop')) return '[Develop]';
  const inner = rawLabel.replace(/^\[|\]$/g, '').trim();
  return rawLabel.trim().startsWith('[') ? `[${inner}]` : inner;
}

function extractNote(body: string): { body: string; note?: string } {
  const quoted = body.match(/"([^"]+)"/);
  if (quoted?.[1]) {
    return {
      body: body.replace(quoted[0], ' '),
      note: quoted[1].trim(),
    };
  }
  const sentence = body.match(/^(.*?)[.]\s+(.+)$/);
  if (sentence?.[2] && findBranches(sentence[2]).length === 0) {
    return { body: sentence[1] || '', note: sentence[2].trim().replace(/[.]+$/, '') };
  }
  return { body };
}

function splitLabelAndBody(line: string): { label: string; body: string } | null {
  const bracket = line.match(/^\[([^\]]+)\]\s*[-–—:]\s*([\s\S]+)$/);
  if (bracket) return { label: bracket[1] || '', body: bracket[2] || '' };
  const colon = line.match(/^([^:]+):\s*([\s\S]+)$/);
  if (colon) return { label: colon[1] || '', body: colon[2] || '' };
  const dash = line.match(/^(.+?)\s+[-–—]\s+([\s\S]+)$/);
  if (dash) return { label: dash[1] || '', body: dash[2] || '' };
  return null;
}

function parseLine(line: string, index: number): BranchMapRule | null {
  const fallback = isFallbackLine(line);
  const parts = splitLabelAndBody(line);
  const labelSource = parts?.label || line;
  const rawBody = parts?.body || line;
  const noted = extractNote(rawBody);
  const branches = findBranches(fallback ? line : noted.body);
  if (!fallback && branches.length === 0) return null;

  const note = noted.note;
  const shape = patternForLabel(labelSource, fallback);
  const rule: BranchMapRule = {
    id: `parsed-${index}`,
    label: displayLabel(labelSource, fallback, line),
    matchType: shape.matchType,
    pattern: shape.pattern,
    branches: branches.length > 0 ? branches : ['develop'],
    mismatchKind: fallback ? 'feature_wrong_base' : mismatchForLabel(labelSource),
  };
  if (note) rule.note = note;
  if (isFrozenLine(line)) rule.frozen = true;
  return rule;
}

/** Interpreta o aviso de bases do gestor (Cristiano) nos formatos de 05/11 e 02/12. */
export function parseBranchMapMessage(raw: string): BranchMapRule[] {
  const lines = (raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rules: BranchMapRule[] = [];
  for (const line of lines) {
    const rule = parseLine(line, rules.length + 1);
    if (rule) rules.push(rule);
  }
  return rules;
}
