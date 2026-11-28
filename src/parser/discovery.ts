import { constants } from 'node:fs';
import { access, lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

import { Minimatch } from 'minimatch';

import type { ParsedDocument } from '../core/types.js';
import { parseDocument } from './parser.js';

const exactNames = new Set([
  'SKILL.md',
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  '.cursorrules',
]);

const defaultIgnores = [
  '.git/**',
  'node_modules/**',
  'dist/**',
  'coverage/**',
  'vendor/**',
];

const maxDocumentBytes = 2 * 1024 * 1024;
const maxConcurrentReads = 16;

export class DiscoveryError extends Error {
  override readonly name = 'DiscoveryError';
}

export async function discoverDocuments(
  target: string,
  ignorePatterns: string[] = [],
): Promise<ParsedDocument[]> {
  const absoluteTarget = path.resolve(target);
  const targetStats = await lstatReadable(absoluteTarget);
  if (targetStats.isSymbolicLink()) {
    throw new DiscoveryError(`Symbolic link targets are not supported: ${target}`);
  }
  await ensureReadable(absoluteTarget);

  if (targetStats.isFile()) {
    return [
      await readDocument(
        absoluteTarget,
        path.dirname(absoluteTarget),
        targetStats.size,
      ),
    ];
  }
  if (!targetStats.isDirectory()) {
    throw new DiscoveryError(`Target is not a file or directory: ${target}`);
  }

  const ignoreMatchers = compileIgnoreMatchers([...defaultIgnores, ...ignorePatterns]);
  const paths = await walkConcurrently(absoluteTarget, ignoreMatchers);
  paths.sort((left, right) => left.localeCompare(right));
  if (paths.length === 0) {
    throw new DiscoveryError(
      `No supported agent instruction files found under ${target}`,
    );
  }
  // Keep result order stable while limiting open files on large repositories.
  return mapConcurrent(paths, maxConcurrentReads, (filePath) =>
    readDocument(filePath, absoluteTarget),
  );
}

async function walkConcurrently(
  root: string,
  ignoreMatchers: readonly Minimatch[],
): Promise<string[]> {
  const results: string[] = [];
  let currentLevel = [root];

  while (currentLevel.length > 0) {
    const nextLevel: string[] = [];
    await mapConcurrent(currentLevel, maxConcurrentReads, async (directory) => {
      const entries = await readdir(directory, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const absolutePath = path.join(directory, entry.name);
        const relativePath = path
          .relative(root, absolutePath)
          .split(path.sep)
          .join('/');
        const matchPath = entry.isDirectory() ? `${relativePath}/` : relativePath;
        if (isIgnored(matchPath, ignoreMatchers)) continue;

        if (entry.isDirectory()) {
          nextLevel.push(absolutePath);
        } else if (entry.isFile() && isSupportedPath(relativePath)) {
          results.push(absolutePath);
        }
      }
    });
    currentLevel = nextLevel;
  }

  return results;
}

function isSupportedPath(relativePath: string): boolean {
  const fileName = path.posix.basename(relativePath);
  return (
    exactNames.has(fileName) ||
    /(?:^|\/)\.cursor\/rules\/.+\.mdc$/u.test(relativePath) ||
    /(?:^|\/)\.github\/instructions\/.+\.instructions\.md$/u.test(relativePath) ||
    /(?:^|\/)\.github\/copilot-instructions\.md$/u.test(relativePath)
  );
}

function compileIgnoreMatchers(patterns: readonly string[]): Minimatch[] {
  return patterns.map((pattern) => {
    const normalized = pattern.replaceAll('\\', '/').replace(/^\.\//u, '');
    return new Minimatch(normalized, { dot: true, matchBase: false });
  });
}

function isIgnored(relativePath: string, matchers: readonly Minimatch[]): boolean {
  const trimmed = relativePath.replace(/\/$/u, '');
  return matchers.some(
    (matcher) =>
      matcher.match(relativePath) ||
      (trimmed !== relativePath && matcher.match(trimmed)),
  );
}

async function readDocument(
  filePath: string,
  root: string,
  knownSize?: number,
): Promise<ParsedDocument> {
  let size = knownSize;
  if (size === undefined) {
    const fileStats = await lstat(filePath);
    if (fileStats.isSymbolicLink() || !fileStats.isFile()) {
      throw new DiscoveryError(`Target is not a regular file: ${filePath}`);
    }
    size = fileStats.size;
  }
  if (size > maxDocumentBytes) {
    throw new DiscoveryError(
      `Instruction file exceeds the 2 MiB static-analysis limit: ${filePath}`,
    );
  }
  const content = await readFile(filePath, 'utf8');
  return parseDocument(filePath, content, root);
}

async function lstatReadable(filePath: string) {
  try {
    return await lstat(filePath);
  } catch {
    throw new DiscoveryError(`Target does not exist or is not readable: ${filePath}`);
  }
}

async function ensureReadable(filePath: string): Promise<void> {
  try {
    await access(filePath, constants.R_OK);
  } catch {
    throw new DiscoveryError(`Target does not exist or is not readable: ${filePath}`);
  }
}

async function mapConcurrent<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex++;
        const item = items[index];
        if (item === undefined) continue;
        results[index] = await worker(item);
      }
    }),
  );
  return results;
}
