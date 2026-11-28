import type { Issue, Rule, RuleContext } from './types.js';
import { ConfigError } from '../config/loader.js';
import type { ResolvedConfig } from '../config/schema.js';

export interface RuleEngineResult {
  issues: Issue[];
  countsByContext: number[];
}

export function validateRuleConfig(
  rules: readonly Rule[],
  config: ResolvedConfig,
): void {
  const knownRuleIds = new Set(rules.map((rule) => rule.id));
  const unknownRuleIds = Object.keys(config.rules).filter(
    (ruleId) => !knownRuleIds.has(ruleId),
  );
  if (unknownRuleIds.length > 0) {
    throw new ConfigError(
      `Unknown SkillBench rule id${unknownRuleIds.length === 1 ? '' : 's'}: ${unknownRuleIds.join(', ')}`,
    );
  }
}

export class RuleEngine {
  constructor(
    private readonly rules: readonly Rule[],
    private readonly config: ResolvedConfig,
  ) {}

  run(contexts: readonly RuleContext[]): Issue[] {
    return this.runDetailed(contexts).issues;
  }

  runDetailed(contexts: readonly RuleContext[]): RuleEngineResult {
    validateRuleConfig(this.rules, this.config);

    const issues: Issue[] = [];
    const countsByContext = new Array<number>(contexts.length).fill(0);
    for (const rule of this.rules) {
      const setting = this.config.rules[rule.id];
      if (setting === 'off') continue;

      contexts.forEach((context, contextIndex) => {
        const detected = rule.check(context);
        if (detected.length === 0) return;
        countsByContext[contextIndex] =
          (countsByContext[contextIndex] ?? 0) + detected.length;
        issues.push(
          ...detected.map((entry) =>
            setting === undefined
              ? entry
              : {
                  ...entry,
                  severity: setting,
                },
          ),
        );
      });
    }

    return {
      issues: issues.sort(compareIssues),
      countsByContext,
    };
  }
}

const severityOrder = { critical: 0, error: 1, warning: 2, info: 3 } as const;

function compareIssues(left: Issue, right: Issue): number {
  return (
    severityOrder[left.severity] - severityOrder[right.severity] ||
    left.path.localeCompare(right.path) ||
    (left.line ?? 0) - (right.line ?? 0) ||
    left.ruleId.localeCompare(right.ruleId)
  );
}
