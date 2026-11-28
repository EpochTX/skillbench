import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');
const duplicateParagraph =
  'Keep this exact plain prose instruction because it is intentionally long enough for duplicate detection.';

function runCli(...arguments_: string[]) {
  return spawnSync(process.execPath, ['--import=tsx', 'src/cli.ts', ...arguments_], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
}

describe('CLI smoke tests', () => {
  it('scans a file and emits stable JSON', () => {
    const result = runCli(
      'scan',
      'tests/fixtures/good-skill/SKILL.md',
      '--format',
      'json',
      '--no-color',
    );
    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout) as {
      schemaVersion: string;
      score: { overall: number };
    };
    expect(report.schemaVersion).toBe('0.1');
    expect(report.score.overall).toBeGreaterThanOrEqual(95);
  });

  it('creates parent directories for --output', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'skillbench-cli-'));
    const outputPath = path.join(directory, 'nested', 'report.json');
    try {
      const result = runCli(
        'scan',
        'tests/fixtures/good-skill/SKILL.md',
        '--format',
        'json',
        '--output',
        outputPath,
        '--no-color',
      );
      expect(result.status).toBe(0);
      const report = JSON.parse(readFileSync(outputPath, 'utf8')) as {
        schemaVersion: string;
      };
      expect(report.schemaVersion).toBe('0.1');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('returns exit code 1 for critical findings in CI mode', () => {
    const result = runCli(
      'scan',
      'tests/fixtures/dangerous-skill/SKILL.md',
      '--ci',
      '--no-color',
    );
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('CRITICAL');
    expect(result.stdout).not.toContain('sk-proj-1234567890abcdefghijklmnopqrstuv');
  });

  it('keeps fix preview mode read-only', () => {
    const result = runCli(
      'fix',
      'tests/fixtures/bad-skill/SKILL.md',
      '--dry-run',
      '--no-color',
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('No files were changed');
  });

  it('applies only deterministic safe fixes with an optional backup', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'skillbench-cli-fix-'));
    const filePath = path.join(directory, 'SKILL.md');
    const source = [
      '---',
      'name: skillbench-cli-fix',
      'description: A deterministic fixture used to verify the SkillBench safe fix command.',
      '---',
      '# Purpose',
      '',
      duplicateParagraph,
      '',
      duplicateParagraph,
      '',
      'Keep this distinct final instruction unchanged.',
      '',
    ].join('\n');
    try {
      writeFileSync(filePath, source, 'utf8');
      const result = runCli('fix', filePath, '--write', '--backup', '--no-color');

      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Applied 1 safe fix');
      expect(existsSync(`${filePath}.skillbench.bak`)).toBe(true);
      expect(readFileSync(`${filePath}.skillbench.bak`, 'utf8')).toBe(source);
      expect(readFileSync(filePath, 'utf8').split(duplicateParagraph)).toHaveLength(2);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('rejects backup mode unless writes are explicitly enabled', () => {
    const result = runCli(
      'fix',
      'tests/fixtures/good-skill/SKILL.md',
      '--backup',
      '--no-color',
    );
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--backup requires --write');
  });

  it('runs score, compatibility, token, security, and badge commands', () => {
    const target = 'tests/fixtures/good-skill/SKILL.md';

    const score = runCli('score', target, '--no-color');
    expect(score.status).toBe(0);
    expect(score.stdout).toContain('Overall Score:');

    const compatibility = runCli('compat', target, '--no-color');
    expect(compatibility.status).toBe(0);
    expect(compatibility.stdout).toContain('Compatibility Report');
    expect(compatibility.stdout).toContain('OpenAI Codex');

    const token = runCli('token', target, '--no-color');
    expect(token.status).toBe(0);
    expect(token.stdout).toContain('Token Efficiency');
    expect(token.stdout).toContain('Estimated Tokens');

    const security = runCli(
      'security',
      'tests/fixtures/dangerous-skill/SKILL.md',
      '--no-color',
    );
    expect(security.status).toBe(0);
    expect(security.stdout).toContain('Security Report');

    const badge = runCli('badge', target);
    expect(badge.status).toBe(0);
    expect(badge.stdout).toContain('https://img.shields.io/badge/SkillBench-');
  });

  it('initializes a configuration through the CLI', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'skillbench-init-'));
    try {
      const result = runCli('init', directory);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Created');
      expect(readFileSync(path.join(directory, '.skillbench.yml'), 'utf8')).toContain(
        'extends: recommended',
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('supports stricter configurable CI thresholds', () => {
    const result = runCli(
      'lint',
      'tests/fixtures/bloated-skill/SKILL.md',
      '--ci',
      '--fail-on',
      'warning',
      '--no-color',
    );
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('SB003');
  });

  it('runs a labeled rule benchmark with machine-readable metrics', () => {
    const result = runCli(
      'benchmark',
      'tests/corpus/rules.yml',
      '--ci',
      '--format',
      'json',
      '--no-color',
    );
    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout) as {
      passed: boolean;
      totals: {
        cases: number;
        precision: number;
        recall: number;
        ruleCoverage: number;
        coveredRules: number;
        totalRules: number;
      };
    };
    expect(report.passed).toBe(true);
    expect(report.totals.cases).toBe(17);
    expect(report.totals.precision).toBe(1);
    expect(report.totals.recall).toBe(1);
    expect(report.totals.ruleCoverage).toBe(1);
    expect(report.totals.coveredRules).toBe(24);
    expect(report.totals.totalRules).toBe(24);
  });

  it('emits SARIF and GitHub annotation formats', () => {
    const sarif = runCli(
      'lint',
      'tests/fixtures/bad-skill/SKILL.md',
      '--format',
      'sarif',
      '--no-color',
    );
    expect(sarif.status).toBe(0);
    expect(JSON.parse(sarif.stdout)).toMatchObject({ version: '2.1.0' });

    const github = runCli(
      'lint',
      'tests/fixtures/dangerous-skill/SKILL.md',
      '--format',
      'github',
      '--no-color',
    );
    expect(github.status).toBe(0);
    expect(github.stdout).toContain('::error');
  });

  it('lists and explains built-in rules', () => {
    const listed = runCli('rules', '--format', 'json', '--no-color');
    expect(listed.status).toBe(0);
    expect(JSON.parse(listed.stdout)).toHaveLength(24);

    const explained = runCli('rules', 'SB102', '--no-color');
    expect(explained.status).toBe(0);
    expect(explained.stdout).toContain('SB102');
    expect(explained.stdout).toContain('safety');
  });

  it('returns exit code 2 for an unknown rule ID', () => {
    const result = runCli('rules', 'SB999', '--no-color');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Unknown rule: SB999');
  });

  it('compares two targets and fails CI only on introduced findings', () => {
    const result = runCli(
      'compare',
      'tests/fixtures/good-skill/SKILL.md',
      'tests/fixtures/dangerous-skill/SKILL.md',
      '--ci',
      '--fail-on',
      'error',
      '--no-color',
    );
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('introduced');
  });

  it('returns exit code 2 and redacts secrets when Commander rejects invalid flags or arguments', () => {
    const rawSecret = 'sk-proj-1234567890abcdefghijklmnopqrstuv';
    const invalidSeverity = runCli('scan', '--fail-on', rawSecret, '--no-color');
    expect(invalidSeverity.status).toBe(2);
    expect(invalidSeverity.stderr).not.toContain(rawSecret);
    expect(invalidSeverity.stderr).toContain('sk-pr…stuv');

    const unknownOption = runCli('scan', `--unknown=${rawSecret}`);
    expect(unknownOption.status).toBe(2);
    expect(unknownOption.stderr).not.toContain(rawSecret);
  });

  it('scopes security --ci exit status to safety findings only', () => {
    const nonSecurityOnly = runCli(
      'security',
      'tests/fixtures/bad-skill/SKILL.md',
      '--ci',
      '--fail-on',
      'warning',
      '--no-color',
    );
    expect(nonSecurityOnly.status).toBe(0);
    expect(nonSecurityOnly.stdout).toContain('No security issues found.');

    const withSecurityIssues = runCli(
      'security',
      'tests/fixtures/dangerous-skill/SKILL.md',
      '--ci',
      '--fail-on',
      'error',
      '--no-color',
    );
    expect(withSecurityIssues.status).toBe(1);
  });
});
