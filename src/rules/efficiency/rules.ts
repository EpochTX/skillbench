import type { Rule } from '../../core/types.js';
import { estimateTokens } from '../../core/token-analyzer.js';
import { scanFencedBlocks } from '../../utils/markdown.js';
import { countMatches } from '../../utils/text.js';
import { issue } from '../types.js';

export const redundantTokensRule: Rule = {
  id: 'SB200',
  name: 'High duplicated-token ratio',
  description:
    'Uses paragraph similarity to estimate tokens that can likely be removed without losing instructions.',
  category: 'efficiency',
  defaultSeverity: 'warning',
  weight: 0.9,
  check(context) {
    if (context.tokens.duplicateTokens < 50 || context.tokens.redundancyRatio < 0.08) {
      return [];
    }
    return [
      issue(this, context, {
        message: `${context.tokens.duplicateTokens.toLocaleString()} estimated tokens repeat earlier paragraphs.`,
        evidence: `Potential reduction: ${(context.tokens.redundancyRatio * 100).toFixed(1)}%.`,
        severity: context.tokens.redundancyRatio >= 0.25 ? 'error' : 'warning',
        suggestion: 'Consolidate repeated guidance into one canonical section.',
      }),
    ];
  },
};

export const repeatedDirectiveRule: Rule = {
  id: 'SB201',
  name: 'Repeated directive markers',
  description:
    'Finds inefficient repetition of modal directives and safety slogans across an instruction.',
  category: 'efficiency',
  defaultSeverity: 'warning',
  weight: 0.6,
  check(context) {
    const count = countMatches(
      context.document.body,
      /\b(?:must|always|never|do not|ensure that|make sure)\b|(?:必须|始终|永远不要|确保|务必)/giu,
    );
    if (count < 16 || count / Math.max(1, context.tokens.estimatedTokens) < 0.018) {
      return [];
    }
    return [
      issue(this, context, {
        message: `${count} directive markers create repetitive instruction overhead.`,
        suggestion:
          'Group related invariants once and use scoped subsections for exceptions.',
      }),
    ];
  },
};

const horizontalRuleLinePattern = /^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/u;
const emptyHeadingLinePattern = /^[ ]{0,3}#{1,6}[ \t]*(?:<!--.*?-->[ \t]*)?$/u;
const decorativeEmojiPattern = /[✅❌⚠🚨🔥⭐💡🎯📌]/gu;

export const markdownNoiseRule: Rule = {
  id: 'SB202',
  name: 'Excessive Markdown noise',
  description:
    'Detects decorative separators, empty headings, and markup-heavy structure with little instructional value.',
  category: 'efficiency',
  defaultSeverity: 'warning',
  weight: 0.5,
  check(context) {
    const bodyLines = context.document.lines.slice(context.document.bodyStartLine - 1);
    const { fencedLines } = scanFencedBlocks(bodyLines, context.document.bodyStartLine);
    let horizontalRules = 0;
    let emptyHeadings = 0;
    let decorativeEmoji = 0;

    bodyLines.forEach((line, index) => {
      if (fencedLines.has(context.document.bodyStartLine + index)) return;
      if (horizontalRuleLinePattern.test(line)) horizontalRules += 1;
      if (emptyHeadingLinePattern.test(line)) emptyHeadings += 1;
      decorativeEmoji += countMatches(line, decorativeEmojiPattern);
    });

    const noise = horizontalRules + emptyHeadings + Math.max(0, decorativeEmoji - 6);
    if (noise < 10) return [];
    return [
      issue(this, context, {
        message: `${noise} decorative or empty Markdown elements add context noise.`,
        suggestion:
          'Use headings only for navigation and remove repeated separators or decorative markers.',
      }),
    ];
  },
};

export const oversizedExamplesRule: Rule = {
  id: 'SB203',
  name: 'Examples dominate the instruction',
  description:
    'Flags large fenced examples that consume most of an always-loaded instruction context.',
  category: 'efficiency',
  defaultSeverity: 'warning',
  weight: 0.7,
  check(context) {
    const bodyLines = context.document.lines.slice(context.document.bodyStartLine - 1);
    const { blocks } = scanFencedBlocks(bodyLines, context.document.bodyStartLine);
    const exampleTokens = blocks.reduce(
      (sum, block) => sum + estimateTokens(block.content),
      0,
    );
    const ratio = exampleTokens / Math.max(1, context.tokens.estimatedTokens);
    if (exampleTokens < 500 || ratio < 0.5) return [];
    return [
      issue(this, context, {
        message: `Fenced examples use about ${(ratio * 100).toFixed(1)}% of estimated tokens.`,
        suggestion:
          'Keep one representative example and move the rest into an on-demand reference file.',
      }),
    ];
  },
};

export const efficiencyRules = [
  redundantTokensRule,
  repeatedDirectiveRule,
  markdownNoiseRule,
  oversizedExamplesRule,
] satisfies Rule[];
