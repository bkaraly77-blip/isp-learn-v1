import { Fragment } from 'react';
import { parseInlineSegments, parseMarkdownBlocks } from './markdown-blocks';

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
            className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]"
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
}

export function StructuredContentRenderer({ markdown }: StructuredContentRendererProps) {
  const blocks = parseMarkdownBlocks(markdown);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 text-start text-sm leading-relaxed text-[var(--text-secondary)]">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': {
            if (block.level === 2) {
              return (
                <h4 key={index} className="pt-2 text-base font-semibold text-[var(--text-primary)]">
                  {renderInline(block.text)}
                </h4>
              );
            }
            return (
              <h5 key={index} className="pt-1 text-sm font-semibold text-[var(--text-primary)]">
                {renderInline(block.text)}
              </h5>
            );
          }

          case 'paragraph':
            return <p key={index}>{renderInline(block.text)}</p>;

          case 'unordered_list':
            return (
              <ul key={index} className="list-disc space-y-1.5 ps-5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInline(item)}</li>
                ))}
              </ul>
            );

          case 'ordered_list':
            return (
              <ol key={index} className="list-decimal space-y-1.5 ps-5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInline(item)}</li>
                ))}
              </ol>
            );

          case 'blockquote':
            return (
              <blockquote
                key={index}
                className="space-y-1 rounded-e-xl border-s-4 border-[var(--brand-primary)] bg-[var(--surface-subtle)] py-2.5 ps-4 pe-3 text-sm text-[var(--text-primary)]"
              >
                {block.lines.map((line, lineIdx) => (
                  <p key={lineIdx}>{renderInline(line)}</p>
                ))}
              </blockquote>
            );

          case 'table':
            return (
              <div
                key={index}
                className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]"
              >
                <table className="min-w-full border-collapse text-start text-xs">
                  <thead className="bg-[var(--surface-subtle)] text-[var(--text-primary)]">
                    <tr>
                      {block.headers.map((header, colIdx) => (
                        <th
                          key={colIdx}
                          scope="col"
                          className="border-b border-[var(--border-subtle)] px-3 py-2 text-start font-semibold"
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
                        className="border-b border-[var(--border-subtle)] last:border-b-0"
                      >
                        {row.map((cell, colIdx) => (
                          <td key={colIdx} className="px-3 py-2 text-start align-top">
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

          case 'divider':
            return <hr key={index} className="border-[var(--border-subtle)]" />;
        }
      })}
    </div>
  );
}
