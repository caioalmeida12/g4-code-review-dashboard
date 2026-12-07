import type { BranchMapMismatchKind, BranchMapRule } from '../types/branchMap.js';

const ANTECIPAR_VERSION_RE = /\[Antecipar\s+\d+\.\d+(?:\.\d+)?\]/i;

export function normalizeBranchMapText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function branchesOf(rule: BranchMapRule): string[] {
  const list = (rule.branches || []).map((branch) => branch.trim()).filter(Boolean);
  return list.length > 0 ? list : ['develop'];
}

function ruleMatches(rule: BranchMapRule, title: string): boolean {
  if (rule.matchType === 'fallback') return false;
  if (rule.matchType === 'prefix') {
    const pattern = normalizeBranchMapText(rule.pattern || '');
    if (!pattern) return false;
    return normalizeBranchMapText(title).includes(pattern);
  }
  if (rule.matchType === 'regex') {
    if (!rule.pattern) return false;
    try {
      return new RegExp(rule.pattern, 'i').test(title);
    } catch {
      return false;
    }
  }
  return false;
}

function firstSpecificRule(title: string, rules: BranchMapRule[]): BranchMapRule | null {
  for (const rule of rules) {
    if (ruleMatches(rule, title)) return rule;
  }
  return null;
}

/**
 * Regra que vale para o título.
 * `null` = Antecipar sem regra explícita (perguntar, não automatizar).
 */
export function resolveBranchMapRule(
  title: string,
  rules: BranchMapRule[],
): BranchMapRule | null | undefined {
  const matched = firstSpecificRule(title, rules);
  if (matched) return matched;
  if (ANTECIPAR_VERSION_RE.test(title)) return null;
  return rules.find((rule) => rule.matchType === 'fallback');
}

export function allowedTargetsFromRules(
  title: string,
  rules: BranchMapRule[],
): string[] | null {
  const rule = resolveBranchMapRule(title, rules);
  if (rule === null) return null;
  if (!rule) return ['develop'];
  return branchesOf(rule);
}

export function classifyMismatchFromRules(
  title: string,
  targetBranch: string,
  rules: BranchMapRule[],
): BranchMapMismatchKind | null {
  const target = (targetBranch || '').trim();
  const rule = resolveBranchMapRule(title, rules);
  if (rule === null) return null;
  const allowed = rule ? branchesOf(rule) : ['develop'];
  if (allowed.includes(target)) return null;
  const kind = rule?.mismatchKind ?? 'feature_wrong_base';
  if (kind === 'feature_wrong_base' && target === 'pre-release') return 'feature_on_pre_release';
  return kind;
}
