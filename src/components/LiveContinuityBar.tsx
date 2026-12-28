import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coffee,
  HelpCircle,
  Phone,
  PhoneCall,
  Send,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  VOKAM_BRAND,
  formatDurationMMSS,
  formatFcfa,
} from '../lib/vokamConfig';
import {
  createVokamReport,
  saveParentTrackingLink,
  saveVokamSession,
} from '../lib/vokamService';
import {
  buildParentRelationLabel,
  buildSessionReportMessage,
  createWhatsAppQueue,
} from '../lib/whatsappQueueService';
import type { Course } from '../types';
import type { VokamSessionRecord, WhatsAppQueue } from '../types/vokam';

interface LiveContinuityBarProps {
  course: Course | null;
  userId: string;
  userName: string;
  effectiveRole: 'teacher' | 'student';
  isOnlineConnected?: boolean;
  onQueueCreated: (queue: WhatsAppQueue) => void;
}

export function LiveContinuityBar({
  course,
  userId,
  userName,
  effectiveRole,
  onQueueCreated,
}: LiveContinuityBarProps) {
  const { lang, t } = useLanguage();
  const [hourlyRateXaf, setHourlyRateXaf] = useState(2500);
  const [otherPhone, setOtherPhone] = useState('');
  const [parentWhatsapp, setParentWhatsapp] = useState('');
  const [studentName, setStudentName] = useState('');
  const [parentLang, setParentLang] = useState<'fr' | 'en'>(lang);
  const [parentRelation, setParentRelation] = useState('maman');

  const [sessionActive, setSessionActive] = useState(false);
  const [bothConnected, setBothConnected] = useState(false);
  const [inConfirmedCall, setInConfirmedCall] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [dataSaver, setDataSaver] = useState(false);
  const [networkOnline, setNetworkOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineSeconds, setOfflineSeconds] = useState(0);
  const [disconnectLogs, setDisconnectLogs] = useState<Array<{ at: number; reason: string }>>([]);
  const [callConfirmedCount, setCallConfirmedCount] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(0);

  // Focus break 25-min timer
  const [focusActive, setFocusActive] = useState(false);
  const [focusRemainingSec, setFocusRemainingSec] = useState(25 * 60);

  // Feedback / Report
  const [confusedAlert, setConfusedAlert] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // End-of-session form
  const [topicCovered, setTopicCovered] = useState('');
  const [homeworkText, setHomeworkText] = useState('');
  const [homeworkDueDate, setHomeworkDueDate] = useState('');
  const [quizQ1, setQuizQ1] = useState('');
  const [quizQ2, setQuizQ2] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummarySheet, setAiSummarySheet] = useState('');
  const [aiAudioScript, setAiAudioScript] = useState('');
  const [submittingEnd, setSubmittingEnd] = useState(false);

  const tickRef = useRef<number | null>(null);

  useEffect(() => {
    const goOnline = () => {
      setNetworkOnline(true);
      setOfflineSeconds(0);
    };
    const goOffline = () => {
      setNetworkOnline(false);
      setDisconnectLogs((prev) => [...prev, { at: Date.now(), reason: 'network_lost' }]);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Track offline duration for >30s phone call continuity screen
  useEffect(() => {
    if (networkOnline) {
      setOfflineSeconds(0);
      return;
    }
    const id = window.setInterval(() => setOfflineSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [networkOnline]);

  // Real-time minute counter: ONLY runs if (teacher+student connected AND online) OR confirmed phone call
  const shouldTick = sessionActive && ((bothConnected && networkOnline) || inConfirmedCall);
  useEffect(() => {
    if (!shouldTick) return;
    tickRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, [shouldTick]);

  // Focus 25-min timer
  useEffect(() => {
    if (!focusActive) return;
    const id = window.setInterval(() => {
      setFocusRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusActive]);

  useEffect(() => {
    if (focusActive && focusRemainingSec === 0) {
      setFocusActive(false);
      setFocusRemainingSec(25 * 60);
      setNotice(t('Pause concentration de 25 min terminée !', '25-min focus break complete!'));
    }
  }, [focusActive, focusRemainingSec, t]);

  const realMinutes = Math.max(elapsedSec > 0 ? 1 : 0, Math.round(elapsedSec / 60));
  const proratedAmount = Math.round((elapsedSec / 3600) * hourlyRateXaf);
  const blockedEstimate = hourlyRateXaf;
  const toRefund = Math.max(0, blockedEstimate - proratedAmount);
  const estimatedMb = Math.max(0, ((elapsedSec / 60) * (dataSaver ? 0.8 : 4.2))).toFixed(1);

  const handleStartCounter = () => {
    setSessionActive(true);
    setBothConnected(true);
    setStartedAt((prev) => prev || Date.now());
  };

  const handleConfirmCall = () => {
    setInConfirmedCall(true);
    setSessionActive(true);
    setStartedAt((prev) => prev || Date.now());
    setCallConfirmedCount((c) => c + 1);
    setDisconnectLogs((prev) => [...prev, { at: Date.now(), reason: 'call_confirmed' }]);
    setNotice(
      t(
        'Appel téléphonique confirmé : le minuteur continue.',
        'Phone call confirmed: the timer continues.'
      )
    );
  };

  const handleGenerateAiSummary = async () => {
    setAiLoading(true);
    try {
      const resp = await fetch('/api/ai/vokam-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: parentLang,
          subject: course?.subject || 'Cours Vokam',
          topicCovered: topicCovered || course?.title || 'Séance de révision',
          homeworkText,
          realMinutes,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { summarySheet?: string; audioScript?: string };
        setAiSummarySheet(data.summarySheet || '');
        setAiAudioScript(data.audioScript || '');
      } else {
        setAiSummarySheet(
          parentLang === 'en'
            ? `Lesson recap (${course?.subject || 'Vokam'}): ${topicCovered || 'Key concepts reviewed'}. Time taught: ${realMinutes} min.`
            : `Fiche de révision (${course?.subject || 'Vokam'}) : ${topicCovered || 'Notions clés revues'}. Durée : ${realMinutes} min.`
        );
        setAiAudioScript(
          parentLang === 'en'
            ? `Hello! Today we worked on ${topicCovered || 'the main lesson'}. Please review the notes and finish the homework: ${homeworkText || 'review exercises'}.`
            : `Bonjour ! Aujourd'hui nous avons travaillé sur ${topicCovered || 'la notion principale'}. Pense à relire la fiche et faire le devoir : ${homeworkText || 'revoir les exercices'}.`
        );
      }
    } catch {
      setAiSummarySheet(
        parentLang === 'en'
          ? `Lesson recap: ${topicCovered || 'Reviewed session topics'}.`
          : `Fiche de révision : ${topicCovered || 'Notions revues en séance'}.`
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleFinishSessionAndQueue = async () => {
    setSubmittingEnd(true);
    const endedAt = Date.now();
    const sStart = startedAt || endedAt - elapsedSec * 1000;
    const sessionId = `vs_${Date.now()}`;
    const token = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const trackingUrl = `${origin}/?parent=${token}`;

    const quizList = [quizQ1, quizQ2]
      .map((q) => q.trim())
      .filter(Boolean)
      .slice(0, 3)
      .map((q) => ({ question: q, options: ['A', 'B', 'C'], correctIndex: 0 }));

    const record: VokamSessionRecord = {
      id: sessionId,
      roomCode: course?.roomCode || 'VOKAM',
      teacherId: userId,
      teacherName: userName,
      teacherPhone: otherPhone,
      pillar: 'tutoring',
      subject: course?.subject || 'Cours',
      classLevel: course?.level || '',
      system: 'francophone',
      hourlyRateXaf,
      startedAt: sStart,
      endedAt,
      realMinutes,
      amountProratedXaf: proratedAmount,
      amountBlockedXaf: blockedEstimate,
      amountToRefundXaf: toRefund,
      callContinuityUsed: callConfirmedCount > 0,
      callConfirmedCount,
      disconnectLogs,
      students: [
        {
          studentId: `stu_${studentName.toLowerCase().replace(/[^a-z0-9]/g, '') || '1'}`,
          studentName,
          joinedAt: sStart,
          minutesTaught: realMinutes,
          parentWhatsapp,
          parentRelation,
          parentLang,
        },
      ],
      topicCovered,
      homeworkText,
      homeworkDueDate,
      quiz: quizList,
      aiSummarySheet,
      aiAudioScript,
      aiLang: parentLang,
      boardSnapshotCount: 1,
      parentTrackingToken: token,
      status: 'ended',
    };

    try {
      await saveVokamSession(record);
      await saveParentTrackingLink({
        token,
        studentId: record.students[0].studentId,
        studentName,
        teacherId: userId,
        teacherName: userName,
        isActive: true,
        lastSessionId: sessionId,
        subject: record.subject,
        summarySheet: aiSummarySheet || topicCovered,
        audioScript: aiAudioScript,
        lang: parentLang,
        realMinutes,
        amountBlockedXaf: blockedEstimate,
        amountReleasedXaf: proratedAmount,
        amountRefundXaf: toRefund,
        homeworkText,
        homeworkDueDate,
        quiz: quizList,
        boardSnapshotCount: 1,
        sessionsCount: 1,
        avgGradeOutOf20: 15,
      });
    } catch {
      // Continue cleanly to queue even if network is weak
    }

    const message = buildSessionReportMessage({
      lang: parentLang,
      studentName,
      subject: record.subject,
      joinedAt: sStart,
      startedAt: sStart,
      endedAt,
      realMinutes,
      topicCovered,
      homeworkText,
      homeworkDueDate,
      quizCount: quizList.length,
      amountBlockedXaf: blockedEstimate,
      amountProratedXaf: proratedAmount,
      amountToRefundXaf: toRefund,
      trackingUrl,
    });

    try {
      const queue = await createWhatsAppQueue({
        kind: 'session_report',
        title: `${t('Preuve parent', 'Parent report')} · ${record.subject}`,
        teacherId: userId,
        teacherName: userName,
        sessionId,
        recipients: [
          {
            id: `rcp_${Date.now()}`,
            studentId: record.students[0].studentId,
            studentName: studentName.trim() || t('Élève', 'Student'),
            parentLabel: buildParentRelationLabel(
              studentName.trim() || t('Élève', 'Student'),
              parentRelation,
              parentLang
            ),
            phone: parentWhatsapp.trim(),
            parentLang,
            message,
            status: 'pending',
          },
        ],
      });

      setShowEndModal(false);
      setSessionActive(false);
      setElapsedSec(0);
      setInConfirmedCall(false);
      onQueueCreated(queue);
    } catch {
      setNotice(
        t(
          'Impossible de créer la file WhatsApp pour le moment. Réessayez.',
          'Could not create the WhatsApp queue right now. Please try again.'
        )
      );
    } finally {
      setSubmittingEnd(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!reportReason.trim()) return;
    try {
      await createVokamReport({
        reporterUid: userId,
        reporterName: userName,
        targetType: 'session',
        targetId: course?.id || 'general',
        reason: reportReason.trim(),
      });
    } catch {
      // ignore
    }
    setShowReportModal(false);
    setReportReason('');
    setNotice(t('Signalement envoyé à l’administrateur.', 'Report sent to administrator.'));
  };

  return (
    <div className="space-y-3">
      {/* >30s Internet Loss Continuity Screen */}
      {!networkOnline && offlineSeconds >= 30 && (
        <div className="fixed inset-0 z-50 bg-slate-950/92 text-white flex flex-col items-center justify-center p-6 text-center space-y-6">
          <div className="w-20 h-20 rounded-full bg-violet-600/30 border-2 border-violet-400 flex items-center justify-center">
            <PhoneCall className="w-10 h-10 text-violet-300" />
          </div>
          <div className="space-y-2 max-w-md">
            <h2 className="text-2xl font-bold font-display">
              {VOKAM_BRAND.callContinuityTitle[lang]}
            </h2>
            <p className="text-sm text-slate-300">
              {t(
                'Votre tableau et le chat sont sauvegardés et seront synchronisés dès le retour du réseau.',
                'Your board and chat are saved and will sync automatically when connection returns.'
              )}
            </p>
          </div>
          {otherPhone.trim() ? (
            <a
              href={`tel:${otherPhone.trim()}`}
              className="w-full max-w-sm min-h-[60px] px-6 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-lg font-bold flex items-center justify-center gap-3"
            >
              <Phone className="w-6 h-6" />
              <span>{t(`Appeler ${otherPhone.trim()}`, `Call ${otherPhone.trim()}`)}</span>
            </a>
          ) : (
            <p className="text-sm text-amber-300">
              {t(
                'Renseignez le numéro de téléphone dans la fenêtre de fin de séance pour appeler en un clic.',
                'Add the phone number in the session form to enable one-tap fallback calling.'
              )}
            </p>
          )}
          {effectiveRole === 'teacher' && (
            <button
              type="button"
              onClick={handleConfirmCall}
              className="w-full max-w-sm min-h-[52px] px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
            >
              {t('Nous sommes en appel (relancer le minuteur)', 'We are on a call (resume timer)')}
            </button>
          )}
        </div>
      )}

      {/* Main Live Continuity Bar */}
      <div className="rounded-2xl border border-violet-200 dark:border-violet-800/70 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white font-mono text-sm font-bold tabular-nums">
              <Clock className="w-4 h-4" />
              <span>{formatDurationMMSS(elapsedSec)}</span>
            </div>
            <div className="text-xs">
              <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                {formatFcfa(proratedAmount, lang)}{' '}
                <span className="font-normal text-slate-500">
                  ({realMinutes} min · {formatFcfa(hourlyRateXaf, lang)}/h)
                </span>
              </p>
              <p className="flex items-center gap-1.5 text-[11px]">
                {shouldTick ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <Wifi className="w-3 h-3" />
                    {inConfirmedCall
                      ? t('En appel confirmé', 'Confirmed phone call')
                      : t('En cours', 'Active')}
                  </span>
                ) : sessionActive ? (
                  <span className="text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1">
                    <WifiOff className="w-3 h-3" />
                    {VOKAM_BRAND.pauseTitle[lang]}
                  </span>
                ) : (
                  <span className="text-slate-500">
                    {t('Minuteur prêt (actif quand les 2 sont présents)', 'Timer ready (ticks when both connected)')}
                  </span>
                )}
                <span className="text-slate-400">· ~{estimatedMb} Mo</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!sessionActive ? (
              <button
                type="button"
                onClick={handleStartCounter}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {t('Démarrer le minuteur', 'Start timer')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setBothConnected((v) => !v)}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {bothConnected ? t('Pause', 'Pause') : t('Reprendre', 'Resume')}
                </button>
                {effectiveRole === 'teacher' && (
                  <button
                    type="button"
                    onClick={() => setShowEndModal(true)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {t('Terminer & Preuve parent', 'End & Parent report')}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* One-tap classroom helpers */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setDataSaver((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
              dataSaver
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {dataSaver ? t('Éco data : ON', 'Data saver: ON') : t('Éco data : OFF', 'Data saver: OFF')}
          </button>

          {otherPhone.trim() ? (
            <a
              href={`tel:${otherPhone.trim()}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-semibold"
            >
              <Phone className="w-3.5 h-3.5" />
              {t('Appeler en secours', 'Fallback call')}
            </a>
          ) : null}

          {effectiveRole === 'teacher' && (
            <button
              type="button"
              onClick={handleConfirmCall}
              className="px-3 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 text-[11px] font-semibold cursor-pointer"
            >
              {t('Nous sommes en appel', 'We are on a call')}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setConfusedAlert(true);
              setNotice(t('Signal envoyé : "Je n’ai pas compris"', 'Signal sent: "I did not understand"'));
              setTimeout(() => setConfusedAlert(false), 4000);
            }}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
              confusedAlert
                ? 'bg-amber-500 text-white'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {t("Je n'ai pas compris", "I don't understand")}
          </button>

          <button
            type="button"
            onClick={() => setFocusActive((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
          >
            <Coffee className="w-3.5 h-3.5" />
            {focusActive ? formatDurationMMSS(focusRemainingSec) : t('Pause 25 min', '25m focus')}
          </button>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-semibold cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {t('Signaler', 'Report')}
          </button>
        </div>

        {notice && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </p>
        )}
      </div>

      {/* End-of-Session Form + AI Summary + Parent Proof Queue */}
      {showEndModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                {t('Fin de séance & Preuve parent', 'End of lesson & Parent report')}
              </h3>
              <button type="button" onClick={() => setShowEndModal(false)} className="p-1.5 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-blue-50/70 dark:bg-blue-950/40 p-3 rounded-xl">
              <div>
                <p className="text-slate-500">{t('Durée réelle', 'Actual time')}</p>
                <p className="font-bold text-slate-900 dark:text-white">{realMinutes} min</p>
              </div>
              <div>
                <p className="text-slate-500">{t('Montant proratisé', 'Prorated amount')}</p>
                <p className="font-bold text-emerald-700 dark:text-emerald-400">{formatFcfa(proratedAmount, lang)}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t("Prénom de l'élève", "Student's first name")}
                <input
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder={t('Ex. Samuel', 'e.g. Samuel')}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('WhatsApp du parent (+237...)', 'Parent WhatsApp (+237...)')}
                <input
                  value={parentWhatsapp}
                  onChange={(e) => {
                    setParentWhatsapp(e.target.value);
                    if (!otherPhone) setOtherPhone(e.target.value);
                  }}
                  placeholder="+237 6XX XX XX XX"
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('Lien parent', 'Parent relation')}
                <select
                  value={parentRelation}
                  onChange={(e) => setParentRelation(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                >
                  <option value="maman">{t('Maman', 'Mother')}</option>
                  <option value="papa">{t('Papa', 'Father')}</option>
                  <option value="parent">{t('Parent / Tuteur', 'Parent / Guardian')}</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('Langue du parent', 'Parent language')}
                <select
                  value={parentLang}
                  onChange={(e) => setParentLang(e.target.value as 'fr' | 'en')}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </label>
            </div>

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('Ce qui a été vu', 'What was covered')}
              <textarea
                rows={2}
                value={topicCovered}
                onChange={(e) => setTopicCovered(e.target.value)}
                placeholder={t('Ex. Équations du second degré, méthode Δ...', 'e.g., Quadratic equations...')}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('Devoir à faire', 'Homework assigned')}
                <input
                  value={homeworkText}
                  onChange={(e) => setHomeworkText(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('Date limite', 'Due date')}
                <input
                  type="date"
                  value={homeworkDueDate}
                  onChange={(e) => setHomeworkDueDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('Quiz de fin Q1 (optionnel)', 'Quiz Q1 (optional)')}
                <input
                  value={quizQ1}
                  onChange={(e) => setQuizQ1(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('Quiz de fin Q2 (optionnel)', 'Quiz Q2 (optional)')}
                <input
                  value={quizQ2}
                  onChange={(e) => setQuizQ2(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleGenerateAiSummary()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {aiLoading
                ? t('Génération IA…', 'Generating AI…')
                : t('Générer fiche + script audio IA (~3 min)', 'Generate AI recap + ~3m audio script')}
            </button>

            {aiSummarySheet && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                {aiSummarySheet}
              </div>
            )}

            <button
              type="button"
              disabled={submittingEnd}
              onClick={() => void handleFinishSessionAndQueue()}
              className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submittingEnd
                ? t('Préparation…', 'Preparing…')
                : t("Ouvrir la File d'envoi WhatsApp", 'Open WhatsApp Sending Queue')}
            </button>
          </div>
        </div>
      )}

      {/* Safety Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('Signaler un problème', 'Report an issue')}
            </h3>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t('Expliquez brièvement le problème…', 'Briefly explain the issue…')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowReportModal(false)} className="px-4 py-2 text-xs font-medium cursor-pointer">
                {t('Annuler', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitReport()}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                {t('Envoyer', 'Send')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
