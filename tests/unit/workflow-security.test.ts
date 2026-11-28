import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import YAML from 'yaml';

const root = path.resolve(import.meta.dirname, '../..');
const workflowDirectory = path.join(root, '.github', 'workflows');
const workflowPaths = readdirSync(workflowDirectory)
  .filter((entry) => /\.ya?ml$/u.test(entry))
  .map((entry) => `.github/workflows/${entry}`)
  .sort();
const actionReferencePaths = [
  ...workflowPaths,
  'examples/github-actions/skillbench-sarif.yml',
  'README.md',
  'README_EN.md',
];

function read(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8');
}

describe('workflow supply-chain policy', () => {
  it('pins every third-party action in workflows and copy-paste examples', () => {
    for (const filePath of actionReferencePaths) {
      const content = read(filePath);
      const references = [...content.matchAll(/uses:\s+[^@\s]+@([^\s#]+)/gu)].map(
        (match) => match[1] ?? '',
      );

      expect(references.length, `${filePath} should use actions`).toBeGreaterThan(0);
      for (const reference of references) {
        expect(reference, `${filePath} contains an unpinned action`).toMatch(
          /^[0-9a-f]{40}$/u,
        );
      }
    }
  });

  it('does not persist checkout credentials in any project workflow', () => {
    for (const filePath of workflowPaths) {
      const workflow = read(filePath);
      const checkoutCount = [...workflow.matchAll(/uses:\s+actions\/checkout@/gu)]
        .length;
      const disabledCredentialCount = [
        ...workflow.matchAll(/persist-credentials:\s+false/gu),
      ].length;

      expect(
        checkoutCount,
        `${filePath} should check out the repository`,
      ).toBeGreaterThan(0);
      expect(
        disabledCredentialCount,
        `${filePath} must disable checkout credential persistence`,
      ).toBe(checkoutCount);
    }
  });

  it('declares explicit permissions and avoids ${{ ... }} interpolation inside run: scripts', () => {
    for (const filePath of [
      ...workflowPaths,
      'examples/github-actions/skillbench-sarif.yml',
    ]) {
      const parsed = YAML.parse(read(filePath)) as {
        permissions?: Record<string, string>;
        jobs?: Record<string, { steps?: { name?: string; run?: string }[] }>;
      };
      expect(
        parsed.permissions,
        `${filePath} must declare top-level permissions`,
      ).toBeDefined();

      for (const [jobName, job] of Object.entries(parsed.jobs ?? {})) {
        for (const step of job.steps ?? []) {
          if (typeof step.run === 'string') {
            expect(
              step.run,
              `${filePath} job "${jobName}" step "${step.name ?? step.run}" must pass GitHub expressions via env: instead of interpolating inside run:`,
            ).not.toContain('${{');
          }
        }
      }
    }
  });
});
