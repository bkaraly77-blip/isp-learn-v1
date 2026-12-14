import { describe, expect, it } from 'vitest';
import {
  extractExpressSummary,
  parseInlineSegments,
  parseMarkdownBlocks,
} from './markdown-blocks';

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

  it('extracts express summary prioritizing warnings then takeaways in FR & AR, and falls back to objectives', () => {
    const markdownFr = [
      '> **À retenir :** Friction **20 à 30 secondes** sur mains sèches.',
      '',
      '> **Attention :** Ne jamais recapuchonner les aiguilles.',
      '',
      '> Repère informatif neutre ignoré.',
    ].join('\n');

    const summaryFr = extractExpressSummary(markdownFr, [{ fr: 'Objectif secondaire' }], 'fr');
    expect(summaryFr).toEqual([
      { id: 'warn-1', kind: 'warning', text: 'Ne jamais recapuchonner les aiguilles.' },
      { id: 'take-1', kind: 'takeaway', text: 'Friction 20 à 30 secondes sur mains sèches.' },
    ]);

    const markdownAr = [
      '> **للتذكر:** الفرك الكحولي لمدة 20 إلى 30 ثانية.',
      '',
      '> **تنبيه:** عدم إعادة تغطية الإبر أبداً.',
    ].join('\n');

    const summaryAr = extractExpressSummary(markdownAr, [], 'ar');
    expect(summaryAr).toEqual([
      { id: 'warn-1', kind: 'warning', text: 'عدم إعادة تغطية الإبر أبداً.' },
      { id: 'take-1', kind: 'takeaway', text: 'الفرك الكحولي لمدة 20 إلى 30 ثانية.' },
    ]);

    // Fallback to learningObjectives when < 2 callouts exist, capped at maxItems = 5
    const fallback = extractExpressSummary(
      '> **Attention :** Vérifier la SpO2 < 90 %.',
      [
        { fr: 'Objectif 1', ar: 'هدف 1' },
        { fr: 'Objectif 2', ar: 'هدف 2' },
        { fr: 'Objectif 3', ar: 'هدف 3' },
        { fr: 'Objectif 4', ar: 'هدف 4' },
        { fr: 'Objectif 5', ar: 'هدف 5' },
      ],
      'ar',
      5,
    );
    expect(fallback).toHaveLength(5);
    expect(fallback[0]).toEqual({
      id: 'warn-1',
      kind: 'warning',
      text: 'Vérifier la SpO2 < 90 %.',
    });
    expect(fallback[1]).toEqual({ id: 'obj-2', kind: 'objective', text: 'هدف 1' });
  });
});
