export interface FencedCodeBlock {
  content: string;
  startLine: number;
  endLine: number;
}

export interface FencedScanResult {
  fencedLines: Set<number>;
  blocks: FencedCodeBlock[];
}

export interface ParsedHeading {
  depth: number;
  title: string;
}

interface ActiveFence {
  marker: '`' | '~';
  length: number;
  startLine: number;
  contentLines: string[];
}

const openingFencePattern = /^[ ]{0,3}(`{3,}|~{3,})(.*)$/u;
const closingFencePattern = /^[ ]{0,3}(`{3,}|~{3,})[ \t]*$/u;
const atxHeadingPattern = /^[ ]{0,3}(#{1,6})[ \t]+(.+?)[ \t]*$/u;

export function scanFencedBlocks(
  lines: readonly string[],
  startLine = 1,
): FencedScanResult {
  const fencedLines = new Set<number>();
  const blocks: FencedCodeBlock[] = [];
  let active: ActiveFence | undefined;

  lines.forEach((line, index) => {
    const lineNumber = startLine + index;
    if (!active) {
      const match = openingFencePattern.exec(line);
      if (!match) return;
      const fence = match[1] ?? '';
      const marker = fence[0] as '`' | '~' | undefined;
      const info = match[2] ?? '';
      if (!marker) return;
      // CommonMark §4.5: backtick fence info strings cannot contain backticks.
      if (marker === '`' && info.includes('`')) return;

      fencedLines.add(lineNumber);
      active = {
        marker,
        length: fence.length,
        startLine: lineNumber,
        contentLines: [],
      };
      return;
    }

    fencedLines.add(lineNumber);
    const closeMatch = closingFencePattern.exec(line);
    const closeFence = closeMatch?.[1];
    if (closeFence?.startsWith(active.marker) && closeFence.length >= active.length) {
      blocks.push({
        content: active.contentLines.join('\n'),
        startLine: active.startLine,
        endLine: lineNumber,
      });
      active = undefined;
      return;
    }

    active.contentLines.push(line);
  });

  return { fencedLines, blocks };
}

export function parseAtxHeading(line: string): ParsedHeading | undefined {
  const match = atxHeadingPattern.exec(line);
  if (!match) return undefined;
  const hashes = match[1] ?? '#';
  const rawTitle = match[2] ?? '';
  // CommonMark §4.2: strip optional closing '#' sequence only when preceded by spaces/tabs.
  if (/^#+$/u.test(rawTitle)) return undefined;
  const title = rawTitle.replace(/[ \t]+#+$/u, '').trim();
  if (!title) return undefined;
  return {
    depth: hashes.length,
    title,
  };
}
