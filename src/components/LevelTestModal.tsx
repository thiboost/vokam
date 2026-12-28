import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, ChevronRight, Compass, X } from 'lucide-react';
import type { Course, LevelTestResult } from '../types';
import {
  computeLevelBadge,
  getDiagnosticQuestionsForCourse,
  getLevelBadgeClasses,
  getLevelBadgeLabel,
  saveLevelTestResult,
} from '../lib/levelTestService';

interface LevelTestModalProps {
  course: Course;
  studentId: string;
  studentName: string;
  onClose: () => void;
  onCompleted?: (result: LevelTestResult) => void;
}

export const LevelTestModal: React.FC<LevelTestModalProps> = ({
  course,
  studentId,
  studentName,
  onClose,
  onCompleted,
}) => {
  const questions = useMemo(
    () => getDiagnosticQuestionsForCourse(course.simulationType, course.subject),
    [course.simulationType, course.subject]
  );

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => Array(questions.length).fill(-1));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LevelTestResult | null>(null);

  const currentQ = questions[step];
  const selectedChoice = answers[step];
  const isLast = step === questions.length - 1;

  const handleSelect = (optionIdx: number) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[step] = optionIdx;
      return next;
    });
    setError(null);
  };

  const handleNext = async () => {
    if (selectedChoice === -1) {
      setError('Choisissez une réponse pour continuer.');
      return;
    }
    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }

    const score = questions.reduce(
      (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
      0
    );

    setSubmitting(true);
    setError(null);
    try {
      const saved = await saveLevelTestResult({
        courseId: course.id,
        studentId,
        studentName,
        teacherId: course.teacherId,
        score,
        total: questions.length,
      });
      setResult(saved);
      onCompleted?.(saved);
    } catch {
      setError("Impossible d'enregistrer votre score. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  };

  const progressPct = result ? 100 : Math.round(((step + 1) / questions.length) * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Test de niveau — {course.subject}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {course.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Fermer le test"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-5 sm:p-6">
          {result ? (
            <div className="text-center space-y-4 py-2">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Award className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Test terminé !
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Votre résultat est visible par l&apos;enseignant pour adapter le rythme du cours.
                </p>
              </div>
              <div className="inline-flex flex-col items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-6 py-4">
                <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                  {result.score} / {result.total}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${getLevelBadgeClasses(
                    computeLevelBadge(result.score, result.total)
                  )}`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Niveau : {getLevelBadgeLabel(result.levelBadge)}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer transition-colors"
              >
                Accéder à ma classe
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>
                  Question {step + 1} sur {questions.length}
                </span>
                <span>Diagnostic rapide</span>
              </div>

              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                {currentQ.question}
              </h3>

              <div className="space-y-2.5">
                {currentQ.options.map((opt, idx) => {
                  const chosen = selectedChoice === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelect(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors cursor-pointer ${
                        chosen
                          ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-100 font-medium'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
              )}

              <div className="flex items-center justify-between pt-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  disabled={step === 0 || submitting}
                  className="px-3.5 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Précédent
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium cursor-pointer transition-colors"
                >
                  {submitting
                    ? 'Enregistrement...'
                    : isLast
                      ? 'Terminer le test'
                      : 'Suivant'}
                  {!isLast && <ChevronRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
