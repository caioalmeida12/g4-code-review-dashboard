import { DEFAULT_BRANCH_MAP_RULES, type BranchMapRule } from '../types/branchMap';

type Listener = () => void;

function cloneRule(rule: BranchMapRule): BranchMapRule {
  return {
    ...rule,
    branches: [...rule.branches],
  };
}

function cloneRules(rules: BranchMapRule[]): BranchMapRule[] {
  return rules.map(cloneRule);
}

function sameRules(left: BranchMapRule[], right: BranchMapRule[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

let activeRules = cloneRules(DEFAULT_BRANCH_MAP_RULES);
let version = 0;
const listeners = new Set<Listener>();

function commit(next: BranchMapRule[]): void {
  activeRules = cloneRules(next);
  version += 1;
  for (const listener of listeners) listener();
}

export function subscribeBranchMap(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getBranchMapVersion(): number {
  return version;
}

export function getActiveBranchMapRules(): BranchMapRule[] {
  return activeRules;
}

export function setActiveBranchMapRules(rules: BranchMapRule[]): void {
  if (sameRules(activeRules, rules)) return;
  commit(rules);
}

export function resetActiveBranchMapRules(): void {
  if (sameRules(activeRules, DEFAULT_BRANCH_MAP_RULES)) return;
  commit(DEFAULT_BRANCH_MAP_RULES);
}
