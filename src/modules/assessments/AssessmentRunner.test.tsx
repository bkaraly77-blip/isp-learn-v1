import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { evaluateFormativeAssessment, type AssessmentDefinition } from '../../core/domain';
import { AssessmentRunner } from './AssessmentRunner';

const NOW = '2026-12-12T10:00:00.000Z';

function buildMultiMcq(): AssessmentDefinition {
  return {
    id: 'assess-multi-1',
    resourceId: 'res-1',
    format: 'MCQ',
    title: { fr: 'QCM Multi-questions', ar: 'اختبار متعدد الأسئلة' },
    instructions: { fr: 'Répondez aux deux questions formatives.' },
    passingScorePercent: 50,
    isCertifying: false,
    questions: [
      {
        id: 'q1',
        prompt: { fr: 'Première question ?' },
        options: [
          { id: 'q1-a', label: { fr: 'Réponse exacte Q1' } },
          { id: 'q1-b', label: { fr: 'Réponse fausse Q1' } },
        ],
        correctOptionIds: ['q1-a'],
        rationale: { fr: 'Explication pédagogique Q1.' },
      },
      {
        id: 'q2',
        prompt: { fr: 'Deuxième question ?' },
        options: [
          { id: 'q2-a', label: { fr: 'Réponse exacte Q2' } },
          { id: 'q2-b', label: { fr: 'Réponse fausse Q2' } },
        ],
        correctOptionIds: ['q2-a'],
        rationale: { fr: 'Explication pédagogique Q2.' },
      },
    ],
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };
}

function buildFlashcards(): AssessmentDefinition {
  return {
    id: 'assess-fc-1',
    resourceId: 'res-1',
    format: 'FLASHCARD_SELF_CHECK',
    title: { fr: 'Flashcards révision' },
    instructions: { fr: 'Retournez la carte.' },
    passingScorePercent: 50,
    isCertifying: false,
    questions: [
      {
        id: 'fc1',
        prompt: { fr: 'Durée friction SHA ?' },
        options: [
          { id: 'ok', label: { fr: 'Maîtrisé' } },
          { id: 'ko', label: { fr: 'À revoir' } },
        ],
        correctOptionIds: ['ok'],
        rationale: { fr: '20 à 30 secondes.' },
      },
    ],
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };
}

describe('AssessmentRunner — Phase 3 QCM focus, badges distincts et Flashcards', () => {
  it('supporte le mode 1 question vs Toutes, les badges A/B sans casser les labels et la correction par question', async () => {
    const assessment = buildMultiMcq();
    const onSubmitAttempt = vi.fn(async (answers) =>
      evaluateFormativeAssessment(assessment, answers, {
        attemptId: 'att-1',
        completedAt: NOW,
      }),
    );

    render(<AssessmentRunner assessment={assessment} onSubmitAttempt={onSubmitAttempt} />);

    expect(screen.getByText('Question 1 / 2')).toBeInTheDocument();
    expect(screen.getByText('0 / 2 répondues')).toBeInTheDocument();

    // Sélectionner Q1 juste, puis basculer en mode liste et choisir Q2 faux
    fireEvent.click(screen.getByLabelText('Réponse exacte Q1'));
    expect(screen.getByText('1 / 2 répondues')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toutes' }));
    expect(screen.getByText('1. Première question ?')).toBeInTheDocument();
    expect(screen.getByText('2. Deuxième question ?')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Réponse fausse Q2'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’entraînement formatif' }));

    expect(await screen.findByText(/Score formatif : 50% \(1\/2\)/i)).toBeInTheDocument();
    // Badges individuels distincts (pas de mauvais usage de thresholdMet)
    expect(screen.getByText('Correcte')).toBeInTheDocument();
    expect(screen.getByText('À revoir')).toBeInTheDocument();
    expect(screen.getByText('Explication pédagogique Q1.')).toBeInTheDocument();
    expect(screen.getByText('Explication pédagogique Q2.')).toBeInTheDocument();
  });

  it('affiche la carte flashcard recto/verso avec bascule accessible', () => {
    const flashcards = buildFlashcards();
    render(
      <AssessmentRunner
        assessment={flashcards}
        onSubmitAttempt={vi.fn()}
      />,
    );

    expect(screen.getByText('Question — Recto')).toBeInTheDocument();
    const revealBtn = screen.getByRole('button', { name: 'Révéler la réponse' });
    expect(revealBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(revealBtn);
    expect(screen.getByText('Réponse — Verso')).toBeInTheDocument();
    expect(screen.getByText('20 à 30 secondes.')).toBeInTheDocument();
  });
});
