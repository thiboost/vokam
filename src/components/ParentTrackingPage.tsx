import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, Play, Square, Wallet } from 'lucide-react';
import { VokamLogo } from './VokamLogo';
import { LanguageToggle } from './LanguageToggle';
import { useLanguage } from '../contexts/LanguageContext';
import { formatFcfa } from '../lib/vokamConfig';
import { fetchParentTrackingLink } from '../lib/vokamService';
import type { ParentTrackingLink } from '../types/vokam';

interface ParentTrackingPageProps {
  token: string;
  onBackHome: () => void;
}

export function ParentTrackingPage({ token, onBackHome }: ParentTrackingPageProps) {
  const { lang, t } = useLanguage();
  const [link, setLink] = useState<ParentTrackingLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setLoading(true);
    void fetchParentTrackingLink(token).then((found) => {
      setLink(found);
      setLoading(false);
    });
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [token]);

  const handleToggleAudio = () => {
    if (!link?.audioScript || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(link.audioScript);
    utter.lang = link.lang === 'en' ? 'en-US' : 'fr-FR';
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="min-h-screen bg-[#F5F6FB] dark:bg-slate-950 flex flex-col">
      <header className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
        <button type="button" onClick={onBackHome} className="cursor-pointer">
          <VokamLogo size="md" />
        </button>
        <LanguageToggle compact />
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto p-5 space-y-5">
        {loading ? (
          <p className="text-center text-sm text-slate-500 py-12">{t('Chargement du suivi…', 'Loading report…')}</p>
        ) : !link || !link.isActive ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {t('Lien de suivi désactivé ou introuvable', 'Tracking link disabled or not found')}
            </h1>
            <p className="text-sm text-slate-500">
              {t('Demandez un nouveau lien au professeur.', 'Ask the teacher for a new link.')}
            </p>
          </div>
        ) : (
          <>
            <div className="bg-gradient-to-r from-blue-600 to-violet-600 text-white rounded-3xl p-6 space-y-1">
              <p className="text-xs font-semibold opacity-90">{t('Suivi parent sans compte', 'No-account parent tracking')}</p>
              <h1 className="text-2xl font-bold font-display">{link.studentName}</h1>
              <p className="text-sm opacity-90">
                {link.subject} · {t('Prof.', 'Teacher')} {link.teacherName}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-center">
                <Clock className="w-4 h-4 text-blue-600 mx-auto" />
                <p className="text-lg font-bold mt-1 tabular-nums">{link.realMinutes} min</p>
                <p className="text-[11px] text-slate-500">{t('Temps réel', 'Actual time')}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-center">
                <Wallet className="w-4 h-4 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold mt-1 tabular-nums">{formatFcfa(link.amountReleasedXaf, lang)}</p>
                <p className="text-[11px] text-slate-500">{t('Libéré', 'Released')}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-center">
                <BookOpen className="w-4 h-4 text-violet-600 mx-auto" />
                <p className="text-lg font-bold mt-1 tabular-nums">{link.avgGradeOutOf20}/20</p>
                <p className="text-[11px] text-slate-500">{t('Moyenne', 'Average')}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Fiche courte de révision', 'Short revision sheet')}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {link.summarySheet || t('Aucun résumé disponible.', 'No summary available.')}
              </p>

              {link.audioScript && (
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer"
                >
                  {speaking ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {speaking
                    ? t('Arrêter le résumé audio', 'Stop audio summary')
                    : t('Écouter le résumé audio (~3 min)', 'Listen to audio summary (~3 min)')}
                </button>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2 text-sm">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Devoir & Montants', 'Homework & Amounts')}
              </h2>
              <p className="text-slate-700 dark:text-slate-300">
                {link.homeworkText
                  ? `${link.homeworkText}${link.homeworkDueDate ? ` (${link.homeworkDueDate})` : ''}`
                  : t('Aucun devoir pour cette séance.', 'No homework for this session.')}
              </p>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <p>{t('Bloqué', 'Blocked')}: <strong>{formatFcfa(link.amountBlockedXaf, lang)}</strong></p>
                <p>{t('Libéré', 'Released')}: <strong>{formatFcfa(link.amountReleasedXaf, lang)}</strong></p>
                {link.amountRefundXaf > 0 && (
                  <p>{t('À rembourser', 'To refund')}: <strong>{formatFcfa(link.amountRefundXaf, lang)}</strong></p>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
