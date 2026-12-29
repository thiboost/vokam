import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileText,
  Headphones,
  Pause,
  Play,
  Square,
  Video,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatVokamDate } from '../lib/vokamConfig';
import { fetchStudentAudioRecaps } from '../lib/vokamService';
import type { NavTab } from '../types';
import type { VokamSessionRecord } from '../types/vokam';

interface QuickAudioSummaryPlayerProps {
  userId: string;
  onNavigate: (tab: NavTab) => void;
}

interface CachedAudioRecap {
  id: string;
  subject: string;
  classLevel: string;
  teacherName: string;
  endedAt: number;
  startedAt: number;
  realMinutes: number;
  topicCovered: string;
  aiSummarySheet: string;
  aiAudioScript: string;
  aiLang: 'fr' | 'en';
  homeworkText: string;
  homeworkDueDate: string;
}

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

function estimateDurationSeconds(text: string, rate: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  // ~140 words/min natural educational speech speed
  return Math.max(4, Math.round((words / 140) * 60 / rate));
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function pickPreferredVoice(targetLang: 'fr' | 'en'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const prefix = targetLang === 'en' ? 'en' : 'fr';
  const preferredExact = targetLang === 'en' ? ['en-GB', 'en-US'] : ['fr-FR', 'fr-CM', 'fr-CA', 'fr-BE'];
  for (const tag of preferredExact) {
    const exact = voices.find((v) => v.lang.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) || null;
}

function toCachedRecap(s: VokamSessionRecord): CachedAudioRecap {
  return {
    id: s.id,
    subject: s.subject || '',
    classLevel: s.classLevel || '',
    teacherName: s.teacherName || '',
    endedAt: s.endedAt || 0,
    startedAt: s.startedAt || 0,
    realMinutes: s.realMinutes || 0,
    topicCovered: s.topicCovered || '',
    aiSummarySheet: s.aiSummarySheet || '',
    aiAudioScript: s.aiAudioScript || '',
    aiLang: s.aiLang === 'en' ? 'en' : 'fr',
    homeworkText: s.homeworkText || '',
    homeworkDueDate: s.homeworkDueDate || '',
  };
}

export function QuickAudioSummaryPlayer({ userId, onNavigate }: QuickAudioSummaryPlayerProps) {
  const { lang, t } = useLanguage();
  const cacheKey = `vokam_audio_recaps_${userId}`;

  const [recaps, setRecaps] = useState<CachedAudioRecap[]>(() => {
    try {
      const raw = window.localStorage.getItem(cacheKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as CachedAudioRecap[]) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [speedIdx, setSpeedIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showSheet, setShowSheet] = useState(false);

  const charOffsetRef = useRef(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const timerRef = useRef<number | null>(null);
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  const rate = SPEED_OPTIONS[speedIdx];

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopSpeech = useCallback(() => {
    stopTimer();
    activeUtteranceRef.current = null;
    charOffsetRef.current = 0;
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore browser synthesis quirks
      }
    }
    setPlaybackState('idle');
    setElapsedSec(0);
  }, [speechSupported, stopTimer]);

  // Fetch latest student audio recaps from Firestore & cache locally for offline playback
  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchStudentAudioRecaps(userId)
      .then((rows) => {
        if (!active) return;
        if (rows.length > 0) {
          const cleaned = rows.slice(0, 10).map(toCachedRecap);
          setRecaps(cleaned);
          setActiveIndex((prev) => (prev < cleaned.length ? prev : 0));
          try {
            window.localStorage.setItem(cacheKey, JSON.stringify(cleaned));
          } catch {
            // ignore storage quota errors
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, cacheKey]);

  // Ensure voices are warmed up on mobile browsers and cancel cleanly on unmount
  useEffect(() => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.getVoices();
    } catch {
      // ignore
    }
    return () => {
      stopTimer();
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    };
  }, [speechSupported, stopTimer]);

  const current = recaps[activeIndex] || null;
  const spokenText = useMemo(() => {
    if (!current) return '';
    return (current.aiAudioScript || current.aiSummarySheet || current.topicCovered).trim();
  }, [current]);

  const totalSec = useMemo(() => estimateDurationSeconds(spokenText, rate), [spokenText, rate]);

  const startSpeakingFrom = useCallback(
    (text: string, voiceLang: 'fr' | 'en', startOffset: number, playbackRate: number) => {
      if (!speechSupported || !text) return;
      stopTimer();
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      const safeOffset = Math.max(0, Math.min(startOffset, Math.max(0, text.length - 1)));
      const slice = text.slice(safeOffset);
      const utter = new SpeechSynthesisUtterance(slice);
      const preferred = pickPreferredVoice(voiceLang);
      if (preferred) {
        utter.voice = preferred;
        utter.lang = preferred.lang;
      } else {
        utter.lang = voiceLang === 'en' ? 'en-US' : 'fr-FR';
      }
      utter.rate = playbackRate;

      const estimatedTotal = estimateDurationSeconds(text, playbackRate);
      if (safeOffset > 0 && text.length > 0) {
        setElapsedSec(Math.round((safeOffset / text.length) * estimatedTotal));
      } else {
        setElapsedSec(0);
      }

      utter.onboundary = (event) => {
        if (activeUtteranceRef.current !== utter) return;
        const absIndex = safeOffset + (event.charIndex || 0);
        charOffsetRef.current = absIndex;
        if (text.length > 0 && estimatedTotal > 0) {
          setElapsedSec(Math.min(estimatedTotal, Math.round((absIndex / text.length) * estimatedTotal)));
        }
      };

      utter.onend = () => {
        if (activeUtteranceRef.current !== utter) return;
        stopTimer();
        charOffsetRef.current = 0;
        activeUtteranceRef.current = null;
        setElapsedSec(estimatedTotal);
        setPlaybackState('idle');
      };

      utter.onerror = () => {
        if (activeUtteranceRef.current !== utter) return;
        stopTimer();
        activeUtteranceRef.current = null;
        setPlaybackState('idle');
      };

      activeUtteranceRef.current = utter;
      setPlaybackState('playing');
      window.speechSynthesis.speak(utter);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => (prev < estimatedTotal ? prev + 1 : estimatedTotal));
      }, 1000);
    },
    [speechSupported, stopTimer]
  );

  const handleTogglePlay = () => {
    if (!current || !spokenText || !speechSupported) return;
    if (playbackState === 'playing') {
      try {
        window.speechSynthesis.pause();
      } catch {
        // ignore
      }
      stopTimer();
      setPlaybackState('paused');
      return;
    }
    if (playbackState === 'paused' && window.speechSynthesis.paused) {
      try {
        window.speechSynthesis.resume();
        setPlaybackState('playing');
        timerRef.current = window.setInterval(() => {
          setElapsedSec((prev) => (prev < totalSec ? prev + 1 : totalSec));
        }, 1000);
        return;
      } catch {
        // fall through to restart from saved offset
      }
    }
    startSpeakingFrom(spokenText, current.aiLang || lang, charOffsetRef.current, rate);
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    const nextRate = SPEED_OPTIONS[nextIdx];
    setSpeedIdx(nextIdx);
    if (playbackState === 'playing' && current && spokenText) {
      startSpeakingFrom(spokenText, current.aiLang || lang, charOffsetRef.current, nextRate);
    }
  };

  const handleSelectTrack = (index: number, autoPlay = false) => {
    if (index < 0 || index >= recaps.length) return;
    stopSpeech();
    setActiveIndex(index);
    setShowSheet(false);
    if (autoPlay && speechSupported) {
      const nextItem = recaps[index];
      const nextText = (nextItem.aiAudioScript || nextItem.aiSummarySheet || nextItem.topicCovered).trim();
      window.setTimeout(() => {
        startSpeakingFrom(nextText, nextItem.aiLang || lang, 0, rate);
      }, 60);
    }
  };

  if (loading && recaps.length === 0) {
    return null;
  }

  // Calm compact prompt when the student doesn't have any recorded voice recap yet
  if (recaps.length === 0) {
    return (
      <section
        aria-label={t('Résumés vocaux des cours', 'Lesson voice recaps')}
        className="rounded-2xl bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-violet-950/50 text-blue-700 dark:text-violet-300 flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {t('Résumés vocaux de vos cours', 'Your lesson voice recaps')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                'Après chaque séance live, le résumé vocal généré par votre enseignant apparaîtra ici pour une écoute rapide, même hors ligne.',
                'After each live lesson, the voice summary created by your teacher appears here for quick playback, even offline.'
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('video')}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#182036] hover:border-blue-500 dark:hover:border-violet-500 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Video className="w-3.5 h-3.5" />
          {t('Rejoindre un cours', 'Join a lesson')}
        </button>
      </section>
    );
  }

  const progressPct = totalSec > 0 ? Math.min(100, Math.round((elapsedSec / totalSec) * 100)) : 0;
  const dateMs = current.endedAt || current.startedAt;
  const recentList = recaps.slice(0, 5);

  return (
    <section
      aria-label={t('Lecteur rapide des résumés vocaux', 'Quick voice recap player')}
      className="rounded-2xl bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] overflow-hidden"
    >
      {/* Header bar */}
      <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-[#E3E6F0]/80 dark:border-[#222B45] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-700 to-violet-700 text-white flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold font-display text-slate-900 dark:text-white leading-tight truncate">
              {t('Résumés vocaux de mes cours', 'My lesson voice recaps')}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t(
                `${recaps.length} séance${recaps.length > 1 ? 's' : ''} prête${recaps.length > 1 ? 's' : ''} à écouter`,
                `${recaps.length} lesson${recaps.length > 1 ? 's' : ''} ready to listen`
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSheet((v) => !v)}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold text-blue-700 dark:text-violet-300 hover:bg-blue-50 dark:hover:bg-violet-950/50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{showSheet ? t('Masquer la fiche', 'Hide sheet') : t('Lire la fiche', 'Read sheet')}</span>
          {showSheet ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Active audio deck */}
      <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
          <div className="flex items-center gap-1.5 shrink-0">
            {recaps.length > 1 && (
              <button
                type="button"
                aria-label={t('Résumé précédent', 'Previous recap')}
                disabled={activeIndex === 0}
                onClick={() => handleSelectTrack(activeIndex - 1, playbackState === 'playing')}
                className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg border border-[#E3E6F0] dark:border-[#222B45] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182036] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!speechSupported || !spokenText}
              aria-label={
                playbackState === 'playing'
                  ? t('Mettre en pause le résumé vocal', 'Pause voice recap')
                  : t('Écouter le résumé vocal', 'Play voice recap')
              }
              className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 hover:from-blue-800 hover:to-violet-800 disabled:opacity-45 text-white flex items-center justify-center shadow-sm transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              {playbackState === 'playing' ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 ml-0.5" />
              )}
            </button>

            {recaps.length > 1 && (
              <button
                type="button"
                aria-label={t('Résumé suivant', 'Next recap')}
                disabled={activeIndex >= recaps.length - 1}
                onClick={() => handleSelectTrack(activeIndex + 1, playbackState === 'playing')}
                className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg border border-[#E3E6F0] dark:border-[#222B45] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182036] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {current.subject || t('Cours Vokam', 'Vokam Lesson')}
                {current.classLevel ? (
                  <span className="font-sans font-medium text-xs text-slate-500 dark:text-slate-400">
                    {' · '}{current.classLevel}
                  </span>
                ) : null}
              </p>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {dateMs ? formatVokamDate(new Date(dateMs).toISOString(), lang, false) : ''}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {current.teacherName ? `${t('Prof.', 'Teacher')} ${current.teacherName}` : 'Vokam'}
              {current.realMinutes > 0 ? ` · ${current.realMinutes} min` : ''}
              {current.topicCovered ? ` · ${current.topicCovered}` : ''}
            </p>

            {/* Progress bar */}
            <div className="space-y-1">
              <div
                className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0D1B32] via-[#163E8A] to-[#E5A93C] dark:from-[#163E8A] dark:to-[#E5A93C] transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  {playbackState === 'playing' && (
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-violet-600 dark:bg-violet-400 animate-pulse" />
                  )}
                  <span>
                    {playbackState === 'playing'
                      ? t('Lecture', 'Playing')
                      : playbackState === 'paused'
                        ? t('Pause', 'Paused')
                        : formatClock(elapsedSec)}
                  </span>
                </span>
                <span>
                  {formatClock(elapsedSec)} / {formatClock(totalSec)}
                </span>
              </div>
            </div>
          </div>

          {/* Right compact controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCycleSpeed}
              aria-label={t(`Vitesse de lecture ${rate}x`, `Playback speed ${rate}x`)}
              title={t('Changer la vitesse', 'Change playback speed')}
              className="h-9 min-w-[46px] px-2 rounded-lg border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#182036] hover:border-blue-500 dark:hover:border-violet-500 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums cursor-pointer"
            >
              {rate}×
            </button>

            {playbackState !== 'idle' && (
              <button
                type="button"
                onClick={stopSpeech}
                aria-label={t('Arrêter la lecture', 'Stop playback')}
                title={t('Arrêter', 'Stop')}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E3E6F0] dark:border-[#222B45] text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {!speechSupported && (
          <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3.5 py-2.5">
            {t(
              'La lecture vocale automatique n’est pas prise en charge par ce navigateur. Ouvrez la fiche ci-dessus pour lire le résumé complet.',
              'Automatic voice playback is not supported on this browser. Open the sheet above to read the full summary.'
            )}
          </p>
        )}

        {/* Expandable short revision sheet */}
        {showSheet && (
          <div className="rounded-xl bg-[#F6F7FB] dark:bg-[#0E1325] border border-[#E3E6F0] dark:border-[#222B45] p-4 space-y-2.5 animate-fade-in">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Fiche courte de révision', 'Short revision sheet')}
            </p>
            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {current.aiSummarySheet || current.aiAudioScript || current.topicCovered}
            </p>
            {current.homeworkText && (
              <p className="text-xs text-blue-800 dark:text-violet-300 pt-2 border-t border-[#E3E6F0] dark:border-[#222B45]">
                <strong>{t('Devoir :', 'Homework:')}</strong> {current.homeworkText}
                {current.homeworkDueDate ? ` (${current.homeworkDueDate})` : ''}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Compact recent tracks selector */}
      {recentList.length > 1 && (
        <div className="border-t border-[#E3E6F0] dark:border-[#222B45] divide-y divide-[#E3E6F0]/70 dark:divide-[#222B45]/80">
          {recentList.map((item, idx) => {
            const isSelected = idx === activeIndex;
            const est = estimateDurationSeconds(
              (item.aiAudioScript || item.aiSummarySheet || item.topicCovered).trim(),
              1
            );
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTrack(idx, true)}
                className={`w-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/70 dark:bg-violet-950/35 text-blue-800 dark:text-violet-200'
                    : 'hover:bg-[#F6F7FB] dark:hover:bg-[#182036]/70 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-blue-700 dark:bg-violet-600 text-white'
                        : 'bg-slate-100 dark:bg-[#1C253D] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isSelected && playbackState === 'playing' ? (
                      <Pause className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3 ml-0.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {item.subject || t('Cours Vokam', 'Vokam Lesson')}
                      {item.topicCovered ? ` — ${item.topicCovered}` : ''}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  <Clock className="w-3 h-3" />
                  {formatClock(est)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
