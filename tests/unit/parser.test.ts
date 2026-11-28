import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { DiscoveryError, discoverDocuments } from '../../src/parser/discovery.js';
import {
  DocumentParseError,
  detectDocumentKind,
  parseDocument,
} from '../../src/parser/parser.js';

describe('parseDocument', () => {
  it('parses frontmatter, paragraphs, sections, and source lines', () => {
    const filePath = path.join('/repo', 'review-skill', 'SKILL.md');
    const document = parseDocument(
      filePath,
      `---\nname: review-skill\ndescription: Review changes\n---\n\n# Review\n\nFirst paragraph.\n\n## Output\n\nReturn findings.\n`,
      '/repo',
    );

    expect(document.kind).toBe('skill');
    expect(document.relativePath).toBe('review-skill/SKILL.md');
    expect(document.frontmatter).toMatchObject({ name: 'review-skill' });
    expect(document.bodyStartLine).toBe(5);
    expect(document.sections.map((section) => section.title)).toEqual([
      'Review',
      'Output',
    ]);
    expect(document.paragraphs.some((paragraph) => paragraph.startLine === 8)).toBe(
      true,
    );
  });

  it('normalizes Windows newlines and strips leading UTF-8 BOM', () => {
    const document = parseDocument(
      'C:\\repo\\AGENTS.md',
      '\uFEFF# Project\r\n\r\nUse TypeScript.\r\n',
      'C:\\repo',
    );
    expect(document.content).not.toContain('\r');
    expect(document.content).not.toContain('\uFEFF');
    expect(document.kind).toBe('agents');
    expect(document.sections[0]?.title).toBe('Project');
  });

  it('handles empty files without inventing content', () => {
    const document = parseDocument('/repo/SKILL.md', '', '/repo');
    expect(document.body).toBe('');
    expect(document.paragraphs).toEqual([]);
    expect(document.sections).toEqual([]);
  });

  it('preserves Unicode content, trailing C# hashes, and ignores comments in fenced code', () => {
    const document = parseDocument(
      '/repo/SKILL.md',
      [
        '# 说明',
        '',
        '检查中文、한글、かな和 emoji ✅。',
        '',
        '## Learn C#',
        '',
        '```bash',
        '# Not a section heading',
        'dotnet test',
        '```',
        '',
        '## Closing Hash ##',
        '',
        'Done.',
      ].join('\n'),
      '/repo',
    );
    expect(document.content).toContain('中文、한글、かな和 emoji ✅');
    expect(document.sections.map((section) => section.title)).toEqual([
      '说明',
      'Learn C#',
      'Closing Hash',
    ]);
  });

  it('allows indented --- inside YAML block scalars and ... frontmatter closing delimiter', () => {
    const document = parseDocument(
      '/repo/sample/SKILL.md',
      [
        '---',
        'name: sample',
        'description: |',
        '  First line',
        '  ---',
        '  Second line',
        '...',
        '# Purpose',
        '',
        'Body text.',
      ].join('\n'),
      '/repo',
    );
    expect(document.frontmatter).toMatchObject({
      name: 'sample',
      description: 'First line\n---\nSecond line\n',
    });
    expect(document.sections[0]?.title).toBe('Purpose');
  });

  it('rejects malformed, unclosed, or alias-amplified frontmatter', () => {
    expect(() => parseDocument('/repo/SKILL.md', '---\nname: [\n---\nBody')).toThrow(
      DocumentParseError,
    );
    expect(() => parseDocument('/repo/SKILL.md', '---\nname: test')).toThrow(
      'Unclosed YAML frontmatter',
    );

    const aliases = Array.from({ length: 30 }, (_, index) => `k${index}: *base`).join(
      '\n',
    );
    expect(() =>
      parseDocument('/repo/SKILL.md', `---\nbase: &base value\n${aliases}\n---\nBody`),
    ).toThrow(DocumentParseError);
  });

  it('does not misclassify paths where cursor or github lacks a leading dot', () => {
    expect(detectDocumentKind('/repo/my_cursor/rules/typescript.mdc')).toBe('markdown');
    expect(detectDocumentKind('/repo/my_github/instructions/api.instructions.md')).toBe(
      'markdown',
    );
    expect(detectDocumentKind('/repo/pkg/.cursor/rules/typescript.mdc')).toBe(
      'cursor-rule',
    );
    expect(
      detectDocumentKind('/repo/pkg/.github/instructions/api.instructions.md'),
    ).toBe('copilot-path');
  });
});

describe('discoverDocuments', () => {
  it('rejects symbolic link targets directly passed to discovery', async () => {
    if (process.platform === 'win32') return;
    const directory = await mkdtemp(path.join(os.tmpdir(), 'skillbench-symlink-'));
    try {
      const realFile = path.join(directory, 'REAL.md');
      const linkFile = path.join(directory, 'SKILL.md');
      await writeFile(realFile, '# Secret\n', 'utf8');
      await symlink(realFile, linkFile);

      await expect(discoverDocuments(linkFile)).rejects.toBeInstanceOf(DiscoveryError);
      await expect(discoverDocuments(linkFile)).rejects.toThrow('Symbolic link');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('discovers nested scoped Cursor and Copilot instruction files in monorepos', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'skillbench-monorepo-'));
    try {
      const cursorRule = path.join(
        directory,
        'packages',
        'web',
        '.cursor',
        'rules',
        'ui.mdc',
      );
      const copilotPath = path.join(
        directory,
        'packages',
        'web',
        '.github',
        'instructions',
        'ui.instructions.md',
      );
      await mkdir(path.dirname(cursorRule), { recursive: true });
      await mkdir(path.dirname(copilotPath), { recursive: true });
      await writeFile(cursorRule, '---\nalwaysApply: true\n---\nUse strict types.\n');
      await writeFile(
        copilotPath,
        '---\napplyTo: "**/*.tsx"\n---\nUse accessible markup.\n',
      );

      const documents = await discoverDocuments(directory);
      expect(documents.map((doc) => doc.kind).sort()).toEqual([
        'copilot-path',
        'cursor-rule',
      ]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
