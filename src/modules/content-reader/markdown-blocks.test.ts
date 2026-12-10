import { describe, expect, it } from 'vitest';
import { parseInlineSegments, parseMarkdownBlocks } from './markdown-blocks';

describe('Structured Content Markdown Block Parser (zero dependencies)', () => {
  it('parses headings, lists, blockquotes, dividers, tables, and paragraphs cleanly', () => {
    const markdown = [
      '## Étapes clés',
      'Paragraphe introductif avec **gras**, *italique* et `SHA`.',
      '',
      '- Avant contact',
      '- Après geste aseptique',
      '',
      '1. Friction 20 à 30 secondes',
      '2. Séchage complet',
      '',
      '> Rappel : aucun soin clinique personnalisé.',
      '',
      '| Moment | Produit |',
      '| --- | --- |',
      '| Mains propres | SHA |',
      '| Mains souillées | Savon doux |',
      '',
      '---',
    ].join('\n');

    const blocks = parseMarkdownBlocks(markdown);

    expect(blocks).toEqual([
      { type: 'heading', level: 2, text: 'Étapes clés' },
      {
        type: 'paragraph',
        text: 'Paragraphe introductif avec **gras**, *italique* et `SHA`.',
      },
      {
        type: 'unordered_list',
        items: ['Avant contact', 'Après geste aseptique'],
      },
      {
        type: 'ordered_list',
        items: ['Friction 20 à 30 secondes', 'Séchage complet'],
      },
      {
        type: 'blockquote',
        lines: ['Rappel : aucun soin clinique personnalisé.'],
      },
      {
        type: 'table',
        headers: ['Moment', 'Produit'],
        rows: [
          ['Mains propres', 'SHA'],
          ['Mains souillées', 'Savon doux'],
        ],
      },
      { type: 'divider' },
    ]);
  });

  it('parses inline formatting safely without interpreting raw HTML tags', () => {
    const segments = parseInlineSegments('Texte **important** <script>alert(1)</script> `code`');
    expect(segments).toEqual([
      { type: 'text', text: 'Texte ' },
      { type: 'bold', text: 'important' },
      { type: 'text', text: ' <script>alert(1)</script> ' },
      { type: 'code', text: 'code' },
    ]);
  });
});
