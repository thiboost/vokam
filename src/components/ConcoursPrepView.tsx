import React, { useEffect, useRef, useState } from 'react';
import concoursImg from '../assets/images/vokam_concours_1798350707110.jpg';
import { Award, Clock, Sparkles, Timer, Trophy } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatDurationMMSS, getDaysRemaining } from '../lib/vokamConfig';
import {
  fetchConcoursItems,
  fetchMockAttempts,
  recordMockAttempt,
} from '../lib/vokamService';
import type { ConcoursRecord, MockExamAttempt } from '../types/vokam';

interface ConcoursPrepViewProps {
  userId: string;
  onAskAiForConcours: (concoursName: string) => void;
}

const SAMPLE_MOCK_QUESTIONS = [
  { q: 'Quelle est la dérivée de f(x) = 3x² + 2x ?', opts: ['6x + 2', '3x + 2', '6x²'], ok: 0 },
  { q: 'En culture générale, quel organisme coordonne la santé mondiale ?', opts: ['FMI', 'OMS / WHO', 'UNESCO'], ok: 1 },
  { q: 'Si 4 stylos coûtent 600 FCFA, combien coûtent 10 stylos ?', opts: ['1200 FCFA', '1500 FCFA', '1800 FCFA'], ok: 1 },
];

export function ConcoursPrepView({ userId, onAskAiForConcours }: ConcoursPrepViewProps) {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<ConcoursRecord[]>([]);
  const [selected, setSelected] = useState<ConcoursRecord | null>(null);
  const [attempts, setAttempts] = useState<MockExamAttempt[]>([]);
  const [mockActive, setMockActive] = useState(false);
  const [mockRemaining, setMockRemaining] = useState(10 * 60);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [lastScore, setLastScore] = useState<number | null>(null);

  useEffect(() => {
    void fetchConcoursItems().then((list) => {
      const visible = list.filter((i) => !i.isHidden);
      setItems(visible);
      if (visible.length > 0) setSelected(visible[0]);
    });
  }, []);

  useEffect(() => {
    if (selected) {
      void fetchMockAttempts(selected.id).then(setAttempts);
    }
  }, [selected]);

  const submitMockRef = useRef<() => void>(() => {});

  const handleSubmitMock = async () => {
    if (!selected) return;
    try {
      const score = SAMPLE_MOCK_QUESTIONS.reduce(
        (sum, q, idx) => sum + (answers[idx] === q.ok ? 1 : 0),
        0
      );
      const alias = `Candidat #${userId.slice(-4).toUpperCase()}`;
      await recordMockAttempt({
        concoursId: selected.id,
        userId,
        alias,
        subject: selected.code,
        score,
        total: SAMPLE_MOCK_QUESTIONS.length,
        durationSec: 10 * 60 - mockRemaining,
      });
      setLastScore(score);
      setMockActive(false);
      const fresh = await fetchMockAttempts(selected.id);
      setAttempts(fresh);
    } catch {
      setMockActive(false);
    }
  };

  submitMockRef.current = () => {
    void handleSubmitMock();
  };

  useEffect(() => {
    if (!mockActive) return;
    const id = window.setInterval(() => {
      setMockRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          window.setTimeout(() => submitMockRef.current(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mockActive]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl overflow-hidden border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-2">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
            {t('Prépa concours Cameroun et ailleurs', 'Exam Prep Cameroon & Abroad')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            {t('Concours nationaux & bourses', 'National exams & scholarships')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
            {t(
              'Suivez le compte à rebours, entraînez-vous avec des examens blancs chronométrés et révisez avec l’assistant dédié.',
              'Track your countdown, practice with timed mock exams and study with the tailored assistant.'
            )}
          </p>
        </div>
        <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[180px] bg-slate-900">
          <img
            src={concoursImg}
            alt={t('Préparation aux concours Vokam', 'Vokam competitive exam preparation')}
            className="w-full h-full object-cover object-center"
          />
        </div>
      </div>

      {/* Horizontal concours selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {items.map((c) => {
          const active = selected?.id === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelected(c);
                setMockActive(false);
                setLastScore(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-700 dark:bg-violet-600 text-white border-transparent'
                  : 'bg-white dark:bg-[#111626] border-[#E3E6F0] dark:border-[#222B45] text-slate-700 dark:text-slate-300 hover:border-blue-400 dark:hover:border-violet-500'
              }`}
            >
              {c.code}
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-700 dark:text-violet-400">
                    {lang === 'en' ? selected.countryEn : selected.countryFr}
                  </p>
                  <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white">
                    {lang === 'en' ? selected.nameEn : selected.nameFr}
                  </h2>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-violet-700 dark:text-violet-300 tabular-nums">
                  <Clock className="w-4 h-4" />
                  J-{getDaysRemaining(selected.examDateIso)}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E3E6F0] dark:border-[#222B45]">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  {t('Matières des épreuves', 'Exam subjects')}
                </p>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {(lang === 'en' ? selected.subjectsEn : selected.subjectsFr).join(' · ')}
                </p>
              </div>

              {selected.weeklyPlan.length > 0 && (
                <div className="pt-4 border-t border-[#E3E6F0] dark:border-[#222B45]">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    {t('Programme semaine par semaine', 'Week-by-week plan')}
                  </p>
                  <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {selected.weeklyPlan.map((line, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <Award className="w-4 h-4 text-blue-700 dark:text-violet-400 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMockActive(true);
                    setMockRemaining(10 * 60);
                    setAnswers({});
                    setLastScore(null);
                  }}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Timer className="w-4 h-4" />
                  {t('Lancer un examen blanc chronométré', 'Start timed mock exam')}
                </button>
                <button
                  type="button"
                  onClick={() => onAskAiForConcours(lang === 'en' ? selected.nameEn : selected.nameFr)}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#182036] hover:border-blue-400 dark:hover:border-violet-500 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-violet-700 dark:text-violet-400" />
                  {t('Assistant IA spécial concours', 'Concours AI Assistant')}
                </button>
              </div>
            </div>

            {mockActive && (
              <div className="bg-white dark:bg-[#111626] border border-blue-600 dark:border-violet-500 rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#E3E6F0] dark:border-[#222B45]">
                  <p className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    {t('Examen blanc en cours', 'Timed mock in progress')}
                  </p>
                  <span className="font-mono text-base font-bold text-blue-700 dark:text-violet-300 tabular-nums">
                    {formatDurationMMSS(mockRemaining)}
                  </span>
                </div>
                {SAMPLE_MOCK_QUESTIONS.map((q, qi) => (
                  <div key={qi} className="space-y-2.5">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{q.q}</p>
                    <div className="flex flex-wrap gap-2">
                      {q.opts.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => setAnswers((p) => ({ ...p, [qi]: oi }))}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            answers[qi] === oi
                              ? 'bg-blue-700 dark:bg-violet-600 text-white border-transparent'
                              : 'border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#182036] text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => void handleSubmitMock()}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {t('Corriger mon examen blanc', 'Submit mock exam')}
                </button>
              </div>
            )}

            {lastScore !== null && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-sm font-semibold tabular-nums">
                {t(`Résultat enregistré : ${lastScore}/${SAMPLE_MOCK_QUESTIONS.length}`, `Result saved: ${lastScore}/${SAMPLE_MOCK_QUESTIONS.length}`)}
              </div>
            )}
          </div>

          {/* Anonymous Leaderboard */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-6 space-y-4 h-fit">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              {t('Classement anonyme', 'Anonymous ranking')}
            </h3>
            {attempts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                {t('Soyez le premier à passer un examen blanc pour cette prépa.', 'Be the first to take a mock exam for this track.')}
              </p>
            ) : (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45]">
                {attempts.slice(0, 10).map((a, idx) => (
                  <div key={a.id} className="py-3 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      <span className="font-mono text-slate-400 mr-2">#{idx + 1}</span>
                      {a.alias}
                    </span>
                    <span className="font-mono font-bold text-blue-700 dark:text-violet-300">
                      {a.score}/{a.total}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
