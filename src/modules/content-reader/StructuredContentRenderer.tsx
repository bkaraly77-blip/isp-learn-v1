import { AlertTriangle, Info, Lightbulb } from 'lucide-react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { parseInlineSegments, parseMarkdownBlocks } from './markdown-blocks';

export type ReaderFontSize = 'sm' | 'md' | 'lg';

const FONT_SIZE_CLASSES: Record<ReaderFontSize, string> = {
  sm: 'text-[15px]',
  md: 'text-base',
  lg: 'text-lg',
};

type CalloutTone = 'warning' | 'takeaway' | 'info';

const WARNING_PREFIX_REGEX =
  /^(?:attention|alerte|précaution|contre-indication|vigilance|تنبيه|انتبه|تحذير)\b/i;
const TAKEAWAY_PREFIX_REGEX =
  /^(?:à retenir|a retenir|point clé|rappel|ملاحظة مهمة|للتذكر|نقطة أساسية|تذكير)\b/i;

function classifyCalloutTone(lines: readonly string[]): CalloutTone {
  const firstLine = (lines[0] ?? '').replace(/^[*_`]+/, '').trim();
  if (WARNING_PREFIX_REGEX.test(firstLine)) {
    return 'warning';
  }
  if (TAKEAWAY_PREFIX_REGEX.test(firstLine)) {
    return 'takeaway';
  }
  return 'info';
}

const CALLOUT_STYLES: Record<
  CalloutTone,
  { container: string; iconClass: string; Icon: typeof Info }
> = {
  warning: {
    container:
      'border border-[var(--notice-border)]/70 border-s-4 border-s-[var(--notice-border)] bg-[var(--notice-bg)] text-[var(--notice-text)]',
    iconClass: 'text-[var(--notice-text)]',
    Icon: AlertTriangle,
  },
  takeaway: {
    container:
      'border border-[var(--brand-soft-border)] border-s-4 border-s-[var(--brand-primary)] bg-[var(--brand-soft)]/70 text-[var(--text-primary)]',
    iconClass: 'text-[var(--brand-text)]',
    Icon: Lightbulb,
  },
  info: {
    container:
      'border border-[var(--info-border)]/70 border-s-4 border-s-[var(--info-border)] bg-[var(--info-bg)] text-[var(--text-primary)]',
    iconClass: 'text-[var(--info-text)]',
    Icon: Info,
  },
};

function renderInline(text: string) {
  const segments = parseInlineSegments(text);
  return segments.map((segment, index) => {
    switch (segment.type) {
      case 'bold':
        return (
          <strong key={index} className="font-semibold text-[var(--text-primary)]">
            {segment.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={index} className="italic">
            {segment.text}
          </em>
        );
      case 'code':
        return (
          <code
            key={index}
            className="break-words rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[0.875em] text-[var(--text-primary)]"
          >
            {segment.text}
          </code>
        );
      case 'text':
      default:
        return <Fragment key={index}>{segment.text}</Fragment>;
    }
  });
}

interface StructuredContentRendererProps {
  markdown: string;
  fontSize?: ReaderFontSize;
}

export function StructuredContentRenderer({
  markdown,
  fontSize = 'md',
}: StructuredContentRendererProps) {
  const { t } = useTranslation();
  const blocks = parseMarkdownBlocks(markdown);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      className={`space-y-4 text-start leading-[1.75] rtl:leading-[1.9] text-[var(--text-primary)] ${FONT_SIZE_CLASSES[fontSize]}`}
    >
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': {
            if (block.level === 2) {
              return (
                <h4
                  key={index}
                  className="max-w-[65ch] scroll-mt-36 pt-3 text-lg font-bold tracking-tight text-[var(--text-primary)] sm:scroll-mt-32"
                >
                  {renderInline(block.text)}
                </h4>
              );
            }
            return (
              <h5
                key={index}
                className="max-w-[65ch] scroll-mt-36 pt-2 text-base font-semibold text-[var(--text-primary)] sm:scroll-mt-32"
              >
                {renderInline(block.text)}
              </h5>
            );
          }

          case 'paragraph':
            return (
              <p key={index} className="max-w-[65ch] break-words">
                {renderInline(block.text)}
              </p>
            );

          case 'unordered_list':
            return (
              <ul key={index} className="max-w-[65ch] list-disc space-y-2 ps-6">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="break-words">
                    {renderInline(item)}
                  </li>
                ))}
              </ul>
            );

          case 'ordered_list':
            return (
              <ol key={index} className="max-w-[65ch] list-decimal space-y-2 ps-6">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="break-words">
                    {renderInline(item)}
                  </li>
                ))}
              </ol>
            );

          case 'blockquote': {
            const tone = classifyCalloutTone(block.lines);
            const { container, iconClass, Icon } = CALLOUT_STYLES[tone];
            return (
              <blockquote
                key={index}
                className={`max-w-[65ch] rounded-e-xl rounded-s-sm p-4 text-[0.9375em] leading-[1.7] rtl:leading-[1.85] ${container}`}
              >
                <div className="flex items-start gap-3">
                  <Icon className={`mt-1 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden={true} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {block.lines.map((line, lineIdx) => (
                      <p key={lineIdx} className="break-words">
                        {renderInline(line)}
                      </p>
                    ))}
                  </div>
                </div>
              </blockquote>
            );
          }

          case 'table':
            return (
              <div key={index} className="space-y-1.5">
                <div
                  role="region"
                  aria-label={t('reader.tableScrollHint')}
                  tabIndex={0}
                  className="relative overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
                >
                  <table className="min-w-full border-collapse text-start text-sm">
                    <thead className="bg-[var(--surface-subtle)] text-[var(--text-primary)]">
                      <tr>
                        {block.headers.map((header, colIdx) => (
                          <th
                            key={colIdx}
                            scope="col"
                            className="border-b border-[var(--border-subtle)] px-3 py-2.5 text-start text-xs font-semibold uppercase tracking-wide rtl:tracking-normal sm:px-4 sm:py-3"
                          >
                            {renderInline(header)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rowIdx) => (
                        <tr
                          key={rowIdx}
                          className="border-b border-[var(--border-subtle)] odd:bg-[var(--surface-card)] even:bg-[var(--surface-subtle)]/55 last:border-b-0"
                        >
                          {row.map((cell, colIdx) => (
                            <td
                              key={colIdx}
                              className="px-3 py-2.5 text-start align-top text-sm leading-relaxed text-[var(--text-primary)] sm:px-4 sm:py-3"
                            >
                              {renderInline(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-end text-[11px] text-[var(--text-muted)] sm:hidden">
                  {t('reader.tableScrollHint')}
                </p>
              </div>
            );

          case 'divider':
            return <hr key={index} className="max-w-[65ch] border-[var(--border-subtle)]" />;
        }
      })}
    </div>
  );
}
