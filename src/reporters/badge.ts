import type { AnalysisReport } from '../core/types.js';

export function renderBadge(report: AnalysisReport): string {
  const clamped = Math.max(0, Math.min(100, report.score.overall));
  const score = clamped.toFixed(1);
  const color =
    clamped >= 90
      ? 'brightgreen'
      : clamped >= 75
        ? 'yellow'
        : clamped >= 60
          ? 'orange'
          : 'red';
  const message = encodeURIComponent(`${score}/100`);
  return `![SkillBench Score](https://img.shields.io/badge/SkillBench-${message}-${color})`;
}
