import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { buildAssessmentHash, parseLocationFromHash } from '../../app/router-context';
import { createLocalApplicationService, type ExpressReviewItem } from '../../core/application';
import { changeAppLanguage } from '../../core/i18n';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';
import { ExpressReviewRunner } from './ExpressReviewRunner';

const rawSources = import.meta.glob<string>(['./ExpressReviewRunner.tsx', './AssessmentsPage.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

function buildSampleItems(): ExpressReviewItem[] {
  return [
    {
      id: 'a1::q1',
      assessmentId: 'a1',
      assessmentFormat: 'MCQ',
      assessmentTitle: { fr: 'Hygiène des mains', ar: 'نظافة اليدين' },
      domainIds: ['dom-hygiene-prevention'],
      question: {
        id: 'q1',
        prompt: { fr: 'Durée recommandée de friction SHA ?', ar: 'مدة فرك اليدين بالمعقم الكحولي؟' },
        options: [
          { id: 'o1', label: { fr: '20 à 30 secondes', ar: '20 إلى 30 ثانية' } },
          { id: 'o2', label: { fr: '5 secondes', ar: '5 ثوانٍ' } },
        ],
        correctOptionIds: ['o1'],
        rationale: {
          fr: 'Une friction de 20 à 30 secondes assure l’efficacité antimicrobienne.',
          ar: 'يضمن الفرك لمدة 20 إلى 30 ثانية الفعالية المضادة للميكروبات.',
        },
      },
    },
    {
      id: 'a2::q2',
      assessmentId: 'a2',
      assessmentFormat: 'CASE_VIGNETTE',
      assessmentTitle: { fr: 'Triage UMC', ar: 'الفرز الاستعجالي' },
      domainIds: ['dom-urgences'],
      question: {
        id: 'q2',
        prompt: { fr: 'Premier repère face à une détresse respiratoire ?', ar: 'أول معلم أمام ضيق تنفسي؟' },
        options: [
          { id: 'o1', label: { fr: 'Évaluer SpO2 et FR', ar: 'تقييم تشبع الأكسجين ومعدل التنفس' } },
          { id: 'o2', label: { fr: 'Attendre 30 minutes', ar: 'الانتظار 30 دقيقة' } },
        ],
        correctOptionIds: ['o1'],
        rationale: {
          fr: 'L’évaluation immédiate des paramètres respiratoires guide la priorisation.',
          ar: 'التقييم الفوري للمعايير التنفسية يوجه تحديد الأولويات.',
        },
      },
    },
    {
      id: 'a3::q3',
      assessmentId: 'a3',
      assessmentFormat: 'MCQ',
      assessmentTitle: { fr: 'Identitovigilance', ar: 'التحقق من الهوية' },
      domainIds: ['dom-urgences'],
      question: {
        id: 'q3',
        prompt: { fr: 'Quels éléments vérifier ?', ar: 'ما العناصر التي يجب التحقق منها؟' },
        options: [
          { id: 'o1', label: { fr: 'Nom complet', ar: 'الاسم الكامل' } },
          { id: 'o2', label: { fr: 'Date de naissance', ar: 'تاريخ الميلاد' } },
          { id: 'o3', label: { fr: 'Numéro de lit seul', ar: 'رقم السرير فقط' } },
        ],
        correctOptionIds: ['o1', 'o2'],
        rationale: {
          fr: 'Croiser nom complet et date de naissance évite les erreurs d’identification.',
          ar: 'مقاطعة الاسم الكامل وتاريخ الميلاد تمنع أخطاء تحديد الهوية.',
        },
      },
    },
  ];
}

describe('ExpressReviewRunner — Révision express 2 min (FR/AR RTL & C-10)', () => {
  it('enchaîne 3 questions avec justification immédiate, bilan BR-13, Nouvelle série et Retour', async () => {
    const onCompleteSession = vi.fn(async () => {});
    const onNewRound = vi.fn();
    const onExit = vi.fn();

    render(
      <ExpressReviewRunner
        items={buildSampleItems()}
        onCompleteSession={onCompleteSession}
        onNewRound={onNewRound}
        onExit={onExit}
      />,
    );

    // Question 1 / 3 (single choice -> immediate rationale)
    expect(screen.getByText('Question 1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /20 à 30 secondes/i }));
    expect(screen.getByText('Correcte')).toBeInTheDocument();
    expect(
      screen.getByText(/Une friction de 20 à 30 secondes assure l’efficacité antimicrobienne/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Question suivante' }));

    // Question 2 / 3 (wrong choice -> immediate rationale)
    expect(screen.getByText('Question 2 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Attendre 30 minutes/i }));
    expect(screen.getByText('À revoir')).toBeInTheDocument();
    expect(
      screen.getByText(/L’évaluation immédiate des paramètres respiratoires/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Question suivante' }));

    // Question 3 / 3 (multi-choice -> explicit verify button)
    expect(screen.getByText('Question 3 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Nom complet/i }));
    fireEvent.click(screen.getByRole('button', { name: /Date de naissance/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier ma réponse' }));
    expect(screen.getByText('Correcte')).toBeInTheDocument();
    expect(
      screen.getByText(/Croiser nom complet et date de naissance/i),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voir le bilan' }));
    });

    expect(onCompleteSession).toHaveBeenCalledTimes(1);
    expect(onCompleteSession).toHaveBeenCalledWith([
      { assessmentId: 'a1', questionId: 'q1', selectedOptionIds: ['o1'], isCorrect: true },
      { assessmentId: 'a2', questionId: 'q2', selectedOptionIds: ['o2'], isCorrect: false },
      { assessmentId: 'a3', questionId: 'q3', selectedOptionIds: ['o1', 'o2'], isCorrect: true },
    ]);

    expect(screen.getByText('Série express terminée')).toBeInTheDocument();
    expect(screen.getByText('2 / 3 réponses justes')).toBeInTheDocument();
    expect(screen.getByText(/Rappel formatif \(BR-13\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle série (3 questions)' }));
    expect(onNewRound).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('fonctionne en AR (RTL) et respecte strictement les propriétés logiques C-10', async () => {
    for (const [path, source] of Object.entries(rawSources)) {
      expect(source.length, `Source empty: ${path}`).toBeGreaterThan(0);
      expect(source, `Physical CSS class found in ${path}`).not.toMatch(
        /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|rounded-l|rounded-r|origin-left|origin-right)-/,
      );
    }

    await act(async () => {
      await changeAppLanguage('ar');
    });

    const onCompleteSession = vi.fn(async () => {});
    render(
      <ExpressReviewRunner
        items={[buildSampleItems()[0]]}
        onCompleteSession={onCompleteSession}
        onNewRound={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByText('السؤال 1 / 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /20 إلى 30 ثانية/i }));
    expect(screen.getByText(/يضمن الفرك لمدة 20 إلى 30 ثانية/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'عرض الحصيلة' }));
    });

    expect(screen.getByText('انتهت السلسلة السريعة')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'سلسلة جديدة' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'رجوع' })).toBeInTheDocument();
  });

  it('résout les URLs ?assessmentId= et ?mode=express dans le routeur et ouvre directement la cible sur AssessmentsPage', async () => {
    expect(buildAssessmentHash()).toBe('#/plus/evaluations');
    expect(buildAssessmentHash('assess-1')).toBe('#/plus/evaluations?assessmentId=assess-1');
    expect(buildAssessmentHash(undefined, 'express')).toBe('#/plus/evaluations?mode=express');
    expect(buildAssessmentHash('express')).toBe('#/plus/evaluations?mode=express');

    expect(parseLocationFromHash('#/plus/evaluations?assessmentId=assess-1')).toEqual({
      route: 'assessments',
      params: { assessmentId: 'assess-1' },
    });
    expect(parseLocationFromHash('#/plus/evaluations?mode=express')).toEqual({
      route: 'assessments',
      params: { mode: 'express' },
    });
    expect(parseLocationFromHash('#/plus/evaluations/assess-legacy')).toEqual({
      route: 'assessments',
      params: { assessmentId: 'assess-legacy' },
    });

    const db = new IspLearnDatabase(
      `isp-learn-assess-deeplink-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);
    const now = '2026-12-14T10:00:00.000Z';

    await repos.catalog.saveAssessment({
      id: 'assess-deep-1',
      format: 'MCQ',
      title: { fr: 'QCM Lien Direct' },
      instructions: { fr: 'Répondez.' },
      passingScorePercent: 70,
      isCertifying: false,
      questions: [
        {
          id: 'q1',
          prompt: { fr: 'Question directe ?' },
          options: [
            { id: 'a', label: { fr: 'Option juste' } },
            { id: 'b', label: { fr: 'Option fausse' } },
          ],
          correctOptionIds: ['a'],
          rationale: { fr: 'Justification directe.' },
        },
      ],
      status: 'PUBLISHED',
      version: '1.0.0',
      updatedAt: now,
    });

    const service = createLocalApplicationService({
      appMetadata: repos.appMetadata,
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });

    try {
      window.location.hash = '#/plus/evaluations?assessmentId=assess-deep-1';
      render(<App service={service} />);
      expect(await screen.findByText('QCM Lien Direct')).toBeInTheDocument();
      expect(screen.getByText('1. Question directe ?')).toBeInTheDocument();

      window.location.hash = '#/plus/evaluations?mode=express';
      fireEvent(window, new HashChangeEvent('hashchange'));
      expect(await screen.findByText('Question 1 / 1')).toBeInTheDocument();
      expect(screen.getByText('Question directe ?')).toBeInTheDocument();
    } finally {
      db.close();
      await db.delete();
    }
  });
});
