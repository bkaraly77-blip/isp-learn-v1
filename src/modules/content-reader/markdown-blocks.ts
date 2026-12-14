import type { LocalizedText } from '../../core/domain';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

export type InlineSegment =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 2 | 3 | 4; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'unordered_list'; items: string[] }
  | { type: 'ordered_list'; items: string[] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'divider' };

const HEADING_REGEX = /^(#{1,6})\s+(.+)$/;
const UNORDERED_ITEM_REGEX = /^(?:[-*•])\s+(.+)$/;
const ORDERED_ITEM_REGEX = /^\d+\.\s+(.+)$/;
const BLOCKQUOTE_REGEX = /^>\s?(.*)$/;
const DIVIDER_REGEX = /^(?:---|\*\*\*|___)\s*$/;
const TABLE_SEPARATOR_CELL_REGEX = /^:?-{2,}:?$/;

function splitTableRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) {
    return null;
  }
  const stripped = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells = stripped.split('|').map((cell) => cell.trim());
  return cells.length > 0 ? cells : null;
}

function isTableSeparatorLine(line: string, expectedColumnCount: number): boolean {
  const cells = splitTableRow(line);
  if (!cells || cells.length !== expectedColumnCount) {
    return false;
  }
  return cells.every((cell) => TABLE_SEPARATOR_CELL_REGEX.test(cell));
}

function startsSpecialBlock(lines: readonly string[], index: number): boolean {
  const current = lines[index] ?? '';
  const trimmed = current.trim();
  if (trimmed.length === 0) {
    return true;
  }
  if (
    DIVIDER_REGEX.test(trimmed) ||
    HEADING_REGEX.test(trimmed) ||
    UNORDERED_ITEM_REGEX.test(trimmed) ||
    ORDERED_ITEM_REGEX.test(trimmed) ||
    BLOCKQUOTE_REGEX.test(trimmed)
  ) {
    return true;
  }
  const headerCells = splitTableRow(current);
  const nextLine = lines[index + 1];
  if (headerCells && nextLine !== undefined && isTableSeparatorLine(nextLine, headerCells.length)) {
    return true;
  }
  return false;
}

/**
 * Parses safe inline formatting (**bold**, *italic*, `code`) into plain segments
 * without interpreting or injecting raw HTML.
 */
export function parseInlineSegments(input: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(input);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      segments.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      segments.push({ type: 'italic', text: token.slice(1, -1) });
    } else {
      segments.push({ type: 'text', text: token });
    }
    lastIndex = tokenRegex.lastIndex;
    match = tokenRegex.exec(input);
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', text: input.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text: input }];
}

/**
 * Parses structured educational markdown blocks (headings, lists, blockquotes, tables,
 * dividers, paragraphs) purely in TypeScript with zero external dependencies.
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const rawLine = lines[index] ?? '';
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      index += 1;
      continue;
    }

    if (DIVIDER_REGEX.test(trimmed)) {
      blocks.push({ type: 'divider' });
      index += 1;
      continue;
    }

    const headingMatch = HEADING_REGEX.exec(trimmed);
    if (headingMatch) {
      const hashes = headingMatch[1]?.length ?? 2;
      const level: 2 | 3 | 4 = hashes <= 2 ? 2 : hashes === 3 ? 3 : 4;
      blocks.push({ type: 'heading', level, text: (headingMatch[2] ?? '').trim() });
      index += 1;
      continue;
    }

    const headerCells = splitTableRow(rawLine);
    const nextLine = lines[index + 1];
    if (headerCells && nextLine !== undefined && isTableSeparatorLine(nextLine, headerCells.length)) {
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length) {
        const rowLine = lines[index] ?? '';
        const rowCells = splitTableRow(rowLine);
        if (!rowCells || rowLine.trim().length === 0) {
          break;
        }
        const normalizedRow = headerCells.map((_, colIdx) => rowCells[colIdx] ?? '');
        rows.push(normalizedRow);
        index += 1;
      }
      blocks.push({ type: 'table', headers: headerCells, rows });
      continue;
    }

    if (BLOCKQUOTE_REGEX.test(trimmed)) {
      const quoteLines: string[] = [];
      while (index < lines.length) {
        const match = BLOCKQUOTE_REGEX.exec((lines[index] ?? '').trim());
        if (!match) {
          break;
        }
        const content = (match[1] ?? '').trim();
        if (content.length > 0) {
          quoteLines.push(content);
        }
        index += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({ type: 'blockquote', lines: quoteLines });
      }
      continue;
    }

    if (UNORDERED_ITEM_REGEX.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length) {
        const match = UNORDERED_ITEM_REGEX.exec((lines[index] ?? '').trim());
        if (!match) {
          break;
        }
        items.push((match[1] ?? '').trim());
        index += 1;
      }
      blocks.push({ type: 'unordered_list', items });
      continue;
    }

    if (ORDERED_ITEM_REGEX.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length) {
        const match = ORDERED_ITEM_REGEX.exec((lines[index] ?? '').trim());
        if (!match) {
          break;
        }
        items.push((match[1] ?? '').trim());
        index += 1;
      }
      blocks.push({ type: 'ordered_list', items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length && !startsSpecialBlock(lines, index)) {
      paragraphLines.push((lines[index] ?? '').trim());
      index += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
    } else {
      index += 1;
    }
  }

  return blocks;
}

export type CalloutTone = 'warning' | 'takeaway' | 'info';

const WARNING_PREFIX_REGEX =
  /^(?:attention|alerte|précaution|contre-indication|vigilance|note de sécurité|تنبيه|انتبه|تحذير|ملاحظة سلامة)(?=$|[\s:：\-–—.,;!?])/i;
const TAKEAWAY_PREFIX_REGEX =
  /^(?:à retenir|a retenir|point clé|rappel|ملاحظة مهمة|للتذكر|نقطة أساسية|تذكير)(?=$|[\s:：\-–—.,;!?])/i;

const LEADING_CALLOUT_LABEL_REGEX =
  /^(?:attention|alerte|précaution|contre-indication|vigilance|note de sécurité|à retenir|a retenir|point clé|rappel|تنبيه|انتبه|تحذير|ملاحظة سلامة|ملاحظة مهمة|للتذكر|نقطة أساسية|تذكير)\s*[:：\-–—]?\s*/i;

/**
 * Classifies a blockquote callout into warning, takeaway, or info based on its FR/AR prefix.
 */
export function classifyCalloutTone(lines: readonly string[]): CalloutTone {
  const firstLine = (lines[0] ?? '')
    .replace(/^[#*_`\s⚠️]+/u, '')
    .replace(/[*_`]+/g, '')
    .trim();
  if (WARNING_PREFIX_REGEX.test(firstLine)) {
    return 'warning';
  }
  if (TAKEAWAY_PREFIX_REGEX.test(firstLine)) {
    return 'takeaway';
  }
  return 'info';
}

export interface ExpressSummaryItem {
  id: string;
  kind: 'warning' | 'takeaway' | 'objective';
  text: string;
}

function stripInlineMarkdown(text: string): string {
  return parseInlineSegments(text)
    .map((segment) => segment.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCalloutSummaryText(lines: readonly string[]): string {
  const joined = lines.map((line) => stripInlineMarkdown(line)).join(' ').replace(/\s+/g, ' ').trim();
  const withoutLabel = joined.replace(LEADING_CALLOUT_LABEL_REGEX, '').trim();
  return withoutLabel.length > 0 ? withoutLabel : joined;
}

/**
 * Extracts a concise 60-second express summary (warnings first, then key takeaways,
 * falling back to localized learning objectives if fewer than 2 callouts exist).
 */
export function extractExpressSummary(
  markdown: string,
  learningObjectives: readonly LocalizedText[] = [],
  locale = 'fr',
  maxItems = 5,
): ExpressSummaryItem[] {
  if (maxItems <= 0) {
    return [];
  }

  const blocks = parseMarkdownBlocks(markdown);
  const warnings: ExpressSummaryItem[] = [];
  const takeaways: ExpressSummaryItem[] = [];
  const seenNormalized = new Set<string>();

  for (const block of blocks) {
    if (block.type !== 'blockquote') {
      continue;
    }
    const tone = classifyCalloutTone(block.lines);
    if (tone !== 'warning' && tone !== 'takeaway') {
      continue;
    }
    const text = formatCalloutSummaryText(block.lines);
    const normalized = text.toLowerCase();
    if (text.length === 0 || seenNormalized.has(normalized)) {
      continue;
    }
    seenNormalized.add(normalized);
    if (tone === 'warning') {
      warnings.push({
        id: `warn-${warnings.length + 1}`,
        kind: 'warning',
        text,
      });
    } else {
      takeaways.push({
        id: `take-${takeaways.length + 1}`,
        kind: 'takeaway',
        text,
      });
    }
  }

  const combined: ExpressSummaryItem[] = [...warnings, ...takeaways];

  if (combined.length < 2 && learningObjectives.length > 0) {
    for (const objective of learningObjectives) {
      if (combined.length >= maxItems) {
        break;
      }
      const text = stripInlineMarkdown(resolveLocalizedText(objective, locale));
      const normalized = text.toLowerCase();
      if (text.length === 0 || seenNormalized.has(normalized)) {
        continue;
      }
      seenNormalized.add(normalized);
      combined.push({
        id: `obj-${combined.length + 1}`,
        kind: 'objective',
        text,
      });
    }
  }

  return combined.slice(0, maxItems);
}
