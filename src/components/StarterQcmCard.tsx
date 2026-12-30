import React, { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { STARTER_QCM_BANK } from '../lib/starterCourses';

type QcmDomain = 'all' | 'maths' | 'physique' | 'programmation';

export function StarterQcmCard() {
  const { lang, t } = useLanguage();
  const [domain, setDomain] = useState<QcmDomain>('all');
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const questions = useMemo(
    () => (domain === 'all' ? STARTER_QCM_BANK : STARTER_QCM_BANK.filter((q) => q.domain === domain)),
    [domain]
  );

  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = questions.filter((q) => answers[q.id] === q.correctIndex).length;

  const domainLabels: Record<QcmDomain, string> = {
    all: t('Tous', 'All'),
    maths: t('Mathématiques', 'Mathematics'),
    physique: t('Physique', 'Physics'),
    programmation: t('Programmation', 'Programming'),
  };

  return (
    <div className="bg-white dark:bg-[#0E2038] border border-sky-200/80 dark:border-[#1E3A5F] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#0284C7] dark:text-[#38BDF8]" />
          <div>
            <h3 className="text-base font-bold text-[#0C2340] dark:text-white">
              {t('QCM de mise en confiance', 'Confidence-builder quizzes')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Mathématiques, physique et programmation avec correction immédiate.', 'Mathematics, physics and programming with instant feedback.')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#0284C7] dark:text-[#38BDF8]">
            {correctCount}/{questions.length} {t('réussies', 'correct')}
          </span>
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-[#1E3A5F] text-xs font-semibold text-[#0C2340] dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('Recommencer', 'Reset')}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'maths', 'physique', 'programmation'] as QcmDomain[]).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDomain(d)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              domain === d
                ? 'bg-[#0284C7] text-white border-[#0284C7] dark:bg-[#38BDF8] dark:text-[#0C2340] dark:border-[#38BDF8]'
                : 'bg-sky-50/70 dark:bg-slate-900 border-sky-200/80 dark:border-[#1E3A5F] text-[#0C2340] dark:text-slate-200'
            }`}
          >
            {domainLabels[d]}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {questions.map((q, idx) => {
          const picked = answers[q.id];
          const hasAnswered = picked !== undefined;
          const isCorrect = picked === q.correctIndex;
          return (
            <div key={q.id} className="p-4 rounded-xl bg-sky-50/50 dark:bg-[#071324] border border-sky-100 dark:border-[#1E3A5F] space-y-3">
              <p className="text-sm font-semibold text-[#0C2340] dark:text-white">
                {idx + 1}. {lang === 'en' ? q.questionEn : q.questionFr}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, oi) => {
                  let cls = 'bg-white dark:bg-[#0E2038] border-sky-200/80 dark:border-[#1E3A5F] text-[#0C2340] dark:text-slate-200 hover:border-[#0284C7]';
                  if (hasAnswered) {
                    if (oi === q.correctIndex) {
                      cls = 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                    } else if (oi === picked) {
                      cls = 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-800 dark:text-rose-200';
                    }
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                      className={`text-left px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {hasAnswered && (
                <div className={`flex items-start gap-2 text-xs rounded-lg p-2.5 ${isCorrect ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'bg-sky-100/70 dark:bg-slate-800 text-[#0C2340] dark:text-slate-200'}`}>
                  {isCorrect ? <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />}
                  <span>{lang === 'en' ? q.explanationEn : q.explanationFr}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
