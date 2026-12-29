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
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0A0F1A] flex flex-col">
      <header className="h-16 px-5 border-b border-[#E4E0D5] dark:border-[#243049] bg-[#FAF9F5]/95 dark:bg-[#0A0F1A]/95 backdrop-blur-md flex items-center justify-between">
        <button type="button" onClick={onBackHome} className="cursor-pointer">
          <VokamLogo size="md" />
        </button>
        <LanguageToggle compact />
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto p-5 space-y-5">
        {loading ? (
          <p className="text-center text-sm text-[#4E5A70] dark:text-[#9CA8BE] py-12">{t('Chargement du suivi…', 'Loading report…')}</p>
        ) : !link || !link.isActive ? (
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#E4E0D5] dark:border-[#243049] p-8 text-center space-y-3">
            <h1 className="text-xl font-bold font-display text-[#0D1B32] dark:text-[#F5F3EC]">
              {t('Lien de suivi désactivé ou introuvable', 'Tracking link disabled or not found')}
            </h1>
            <p className="text-sm text-[#4E5A70] dark:text-[#9CA8BE]">
              {t('Demandez un nouveau lien au professeur.', 'Ask the teacher for a new link.')}
            </p>
          </div>
        ) : (
          <>
            <div className="bg-[#0D1B32] dark:bg-[#111827] border border-[#0D1B32] dark:border-[#243049] text-[#FAF9F5] rounded-3xl p-6 sm:p-7 space-y-1.5 relative overflow-hidden">
              <div className="absolute -right-12 -top-12 w-40 h-40 rounded-full bg-[#E5A93C]/15 blur-2xl pointer-events-none" />
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E5A93C] relative">
                {t('Suivi parent sans compte', 'No-account parent tracking')}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold font-display relative">{link.studentName}</h1>
              <p className="text-sm text-[#C7D1E2] relative">
                {link.subject} · {t('Prof.', 'Teacher')} {link.teacherName}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] rounded-2xl p-4 text-center">
                <Clock className="w-4 h-4 text-[#163E8A] dark:text-[#93B4F5] mx-auto" />
                <p className="text-lg font-bold text-[#0D1B32] dark:text-[#F5F3EC] mt-1 tabular-nums">{link.realMinutes} min</p>
                <p className="text-[11px] text-[#4E5A70] dark:text-[#9CA8BE]">{t('Temps réel', 'Actual time')}</p>
              </div>
              <div className="bg-white dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] rounded-2xl p-4 text-center">
                <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-[#0D1B32] dark:text-[#F5F3EC] mt-1 tabular-nums">{formatFcfa(link.amountReleasedXaf, lang)}</p>
                <p className="text-[11px] text-[#4E5A70] dark:text-[#9CA8BE]">{t('Libéré', 'Released')}</p>
              </div>
              <div className="bg-white dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] rounded-2xl p-4 text-center">
                <BookOpen className="w-4 h-4 text-[#B87A14] dark:text-[#E5A93C] mx-auto" />
                <p className="text-lg font-bold text-[#0D1B32] dark:text-[#F5F3EC] mt-1 tabular-nums">{link.avgGradeOutOf20}/20</p>
                <p className="text-[11px] text-[#4E5A70] dark:text-[#9CA8BE]">{t('Moyenne', 'Average')}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold font-display text-[#0D1B32] dark:text-[#F5F3EC]">
                {t('Fiche courte de révision', 'Short revision sheet')}
              </h2>
              <p className="text-sm text-[#324057] dark:text-[#D5DBE7] whitespace-pre-line leading-relaxed">
                {link.summarySheet || t('Aucun résumé disponible.', 'No summary available.')}
              </p>

              {link.audioScript && (
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-xs font-bold transition-colors cursor-pointer"
                >
                  {speaking ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {speaking
                    ? t('Arrêter le résumé audio', 'Stop audio summary')
                    : t('Écouter le résumé audio (~3 min)', 'Listen to audio summary (~3 min)')}
                </button>
              )}
            </div>

            <div className="bg-white dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] rounded-2xl p-5 space-y-2 text-sm">
              <h2 className="text-base font-bold font-display text-[#0D1B32] dark:text-[#F5F3EC]">
                {t('Devoir & Montants', 'Homework & Amounts')}
              </h2>
              <p className="text-[#324057] dark:text-[#D5DBE7]">
                {link.homeworkText
                  ? `${link.homeworkText}${link.homeworkDueDate ? ` (${link.homeworkDueDate})` : ''}`
                  : t('Aucun devoir pour cette séance.', 'No homework for this session.')}
              </p>
              <div className="pt-2 border-t border-[#ECE8DC] dark:border-[#1E293E] text-xs text-[#4E5A70] dark:text-[#9CA8BE] space-y-1">
                <p>{t('Bloqué', 'Blocked')}: <strong className="text-[#0D1B32] dark:text-[#F5F3EC]">{formatFcfa(link.amountBlockedXaf, lang)}</strong></p>
                <p>{t('Libéré', 'Released')}: <strong className="text-[#0D1B32] dark:text-[#F5F3EC]">{formatFcfa(link.amountReleasedXaf, lang)}</strong></p>
                {link.amountRefundXaf > 0 && (
                  <p>{t('À rembourser', 'To refund')}: <strong className="text-[#0D1B32] dark:text-[#F5F3EC]">{formatFcfa(link.amountRefundXaf, lang)}</strong></p>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
