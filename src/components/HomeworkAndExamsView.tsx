import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Image as ImageIcon,
  Mic,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../lib/AuthContext';
import {
  createFinalExam,
  createHomeworkItem,
  fetchFinalExamAttempts,
  fetchFinalExams,
  fetchHomeworkItems,
  fetchHomeworkSubmissions,
  fetchPracticalTrainings,
  gradeHomeworkSubmission,
  saveFinalExamAttempt,
  submitHomework,
} from '../lib/vokamService';
import { issueCertificate, downloadCertificatePng } from '../lib/certificateService';
import {
  buildExamResultQueueMessage,
  buildHomeworkQueueMessage,
  buildParentRelationLabel,
  createWhatsAppQueue,
} from '../lib/whatsappQueueService';
import { enqueueOfflineItem } from '../lib/offlineSync';
import { buildStudentDisplayName } from '../lib/roleLogic';
import type {
  ChildProfile,
  PracticalTraining,
  VokamFinalExam,
  VokamFinalExamAttempt,
  VokamHomework,
  VokamHomeworkSubmission,
  WhatsAppQueue,
} from '../types/vokam';
import { formatVokamDate } from '../lib/vokamConfig';

interface HomeworkAndExamsViewProps {
  onOpenQueue: (queue: WhatsAppQueue) => void;
  onExamActiveChange?: (active: boolean) => void;
  activeChild?: ChildProfile | null;
}

export const HomeworkAndExamsView: React.FC<HomeworkAndExamsViewProps> = ({
  onOpenQueue,
  onExamActiveChange,
  activeChild = null,
}) => {
  const { lang, t } = useLanguage();
  const { user, profile, effectiveRole } = useAuth();
  const isTeacherOrAdmin = effectiveRole === 'teacher';
  const effectiveChild = isTeacherOrAdmin ? null : activeChild;
  const studentDisplayName = buildStudentDisplayName(
    profile?.displayName || user?.displayName || 'Élève',
    effectiveChild
  );

  const [tab, setTab] = useState<'homework' | 'exams'>('homework');
  const [homeworkList, setHomeworkList] = useState<VokamHomework[]>([]);
  const [submissions, setSubmissions] = useState<VokamHomeworkSubmission[]>([]);
  const [exams, setExams] = useState<VokamFinalExam[]>([]);
  const [attempts, setAttempts] = useState<VokamFinalExamAttempt[]>([]);
  const [trainings, setTrainings] = useState<PracticalTraining[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  // Teacher create homework form
  const [showCreateHw, setShowCreateHw] = useState(false);
  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState('Mathématiques');
  const [hwTargetType, setHwTargetType] = useState<'student' | 'group' | 'all'>('all');
  const [hwTargetLabel, setHwTargetLabel] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwDueDate, setHwDueDate] = useState(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [hwAttachment, setHwAttachment] = useState('');
  const [hwModelCorrection, setHwModelCorrection] = useState('');

  // Student submit homework form
  const [activeHwId, setActiveHwId] = useState<string | null>(null);
  const [subText, setSubText] = useState('');
  const [subPhoto, setSubPhoto] = useState('');
  const [subVoiceLabel, setSubVoiceLabel] = useState('');
  const [subParentPhone, setSubParentPhone] = useState(effectiveChild?.parentWhatsapp || '+237');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (effectiveChild?.parentWhatsapp) {
      setSubParentPhone(effectiveChild.parentWhatsapp);
      setExamParentPhone(effectiveChild.parentWhatsapp);
    }
  }, [effectiveChild?.id, effectiveChild?.parentWhatsapp]);

  // Teacher grading state
  const [gradingSubId, setGradingSubId] = useState<string | null>(null);
  const [gradeValue, setGradeValue] = useState('14');
  const [gradeComment, setGradeComment] = useState('');
  const [annotatedNote, setAnnotatedNote] = useState('');
  const [pregradingId, setPregradingId] = useState<string | null>(null);

  // Teacher create final exam form
  const [showCreateExam, setShowCreateExam] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exTrainingId, setExTrainingId] = useState('');
  const [exDurationMin, setExDurationMin] = useState('20');
  const [exPassScore, setExPassScore] = useState('12');
  const [exOpenPrompt, setExOpenPrompt] = useState('');
  const [exPracticalPrompt, setExPracticalPrompt] = useState('');
  const [exQ1, setExQ1] = useState('');
  const [exQ1A, setExQ1A] = useState('');
  const [exQ1B, setExQ1B] = useState('');
  const [exQ1Correct, setExQ1Correct] = useState(0);

  // Active timed exam state (AI disabled during exam!)
  const [activeExam, setActiveExam] = useState<VokamFinalExam | null>(null);
  const [examMcqAnswers, setExamMcqAnswers] = useState<number[]>([]);
  const [examOpenAnswer, setExamOpenAnswer] = useState('');
  const [examPracticalAnswer, setExamPracticalAnswer] = useState('');
  const [examParentPhone, setExamParentPhone] = useState('+237');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [lastAutosaveLabel, setLastAutosaveLabel] = useState('');

  const submitFinalExamRef = useRef<() => void>(() => {});

  const loadAll = async () => {
    if (!user) return;
    try {
      const [hw, subs, exs, atts, trns] = await Promise.all([
        fetchHomeworkItems(),
        fetchHomeworkSubmissions(user.uid, isTeacherOrAdmin),
        fetchFinalExams(),
        fetchFinalExamAttempts(user.uid, isTeacherOrAdmin),
        fetchPracticalTrainings(),
      ]);
      setHomeworkList(hw);
      setSubmissions(subs);
      setExams(exs);
      setAttempts(atts);
      setTrainings(trns);
      if (!exTrainingId && trns.length > 0) setExTrainingId(trns[0].id);
    } catch {
      setStatusMsg(
        t(
          'Impossible de charger les devoirs et examens pour le moment.',
          'Could not load homework and exams right now.'
        )
      );
    }
  };

  useEffect(() => {
    void loadAll();
  }, [user?.uid, isTeacherOrAdmin]);

  // Notify parent shell to hide floating AI assistant during active exam
  useEffect(() => {
    onExamActiveChange?.(Boolean(activeExam));
    return () => {
      onExamActiveChange?.(false);
    };
  }, [activeExam, onExamActiveChange]);

  // Exam countdown timer (auto-submits when time runs out)
  useEffect(() => {
    if (!activeExam) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          window.setTimeout(() => submitFinalExamRef.current(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam]);

  // Auto-save active exam every 30 seconds
  useEffect(() => {
    if (!activeExam || !user) return;
    const saveNow = async () => {
      const attemptId = `att_${activeExam.id}_${user.uid}`;
      const attempt: VokamFinalExamAttempt = {
        id: attemptId,
        examId: activeExam.id,
        trainingId: activeExam.trainingId,
        trainingTitle: activeExam.trainingTitle,
        studentId: user.uid,
        studentName: studentDisplayName,
        parentWhatsapp: examParentPhone,
        mcqAnswers: examMcqAnswers,
        openAnswer: examOpenAnswer,
        practicalAnswer: examPracticalAnswer,
        mcqScore: 0,
        finalScoreOutOf20: null,
        status: 'in_progress',
        updatedAtMs: Date.now(),
      };
      try {
        await saveFinalExamAttempt(attempt);
        setLastAutosaveLabel(
          new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }).format(new Date())
        );
      } catch {
        enqueueOfflineItem('homework_submission', attempt as unknown as Record<string, unknown>);
      }
    };
    const saver = window.setInterval(() => {
      void saveNow();
    }, 30000);
    return () => window.clearInterval(saver);
  }, [activeExam, user, profile, examMcqAnswers, examOpenAnswer, examPracticalAnswer, examParentPhone, lang]);

  const studentAverageOutOf20 = useMemo(() => {
    const graded = submissions.filter(
      (s) => s.studentId === user?.uid && typeof s.gradeOutOf20 === 'number'
    );
    if (graded.length === 0) return null;
    const sum = graded.reduce((acc, s) => acc + (s.gradeOutOf20 || 0), 0);
    return Math.round((sum / graded.length) * 10) / 10;
  }, [submissions, user?.uid]);

  const handleCompressPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl.startsWith('data:image/')) {
        setStatusMsg(t('Format d’image non pris en charge.', 'Unsupported image format.'));
        return;
      }
      if (rawUrl.length <= 120000) {
        setSubPhoto(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setStatusMsg(
            t('Image trop lourde. Choisissez une photo plus petite.', 'Image too large. Choose a smaller photo.')
          );
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let compressed = canvas.toDataURL('image/jpeg', 0.72);
        if (compressed.length > 120000) {
          compressed = canvas.toDataURL('image/jpeg', 0.5);
        }
        if (compressed.length > 120000) {
          setStatusMsg(
            t(
              'Photo trop volumineuse après compression. Essayez une image plus simple.',
              'Photo is still too large after compression. Try a smaller image.'
            )
          );
          return;
        }
        setSubPhoto(compressed);
      };
      img.onerror = () => {
        setStatusMsg(t('Impossible de lire cette image.', 'Unable to read this image.'));
      };
      img.src = rawUrl;
    };
    reader.onerror = () => {
      setStatusMsg(t('Impossible de charger ce fichier.', 'Unable to load this file.'));
    };
    reader.readAsDataURL(file);
  };

  const toggleVoiceNote = async () => {
    if (isRecordingVoice && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecordingVoice(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const start = Date.now();
      rec.onstop = () => {
        const secs = Math.max(1, Math.round((Date.now() - start) / 1000));
        setSubVoiceLabel(
          t(`Note vocale enregistrée (${secs}s)`, `Voice note recorded (${secs}s)`)
        );
        stream.getTracks().forEach((tr) => tr.stop());
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setIsRecordingVoice(true);
    } catch {
      setStatusMsg(
        t('Micro indisponible sur cet appareil.', 'Microphone unavailable on this device.')
      );
    }
  };

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !hwTitle.trim()) return;
    try {
      const created = await createHomeworkItem({
        teacherId: user.uid,
        teacherName: profile?.displayName || user.displayName || 'Enseignant',
        targetType: hwTargetType,
        targetId: hwTargetType === 'all' ? 'all' : hwTargetLabel.trim() || 'group',
        targetLabel:
          hwTargetType === 'all'
            ? t('Toute la classe', 'Whole class')
            : hwTargetLabel.trim() ||
              (hwTargetType === 'group' ? t('Groupe', 'Group') : t('Élève', 'Student')),
        title: hwTitle.trim(),
        subject: hwSubject.trim(),
        instructions: hwInstructions.trim(),
        dueDateIso: hwDueDate,
        maxScore: 20,
        attachmentUrl: hwAttachment.trim(),
        modelCorrection: hwModelCorrection.trim(),
      });
      setHomeworkList((prev) => [created, ...prev]);
      setHwTitle('');
      setHwTargetLabel('');
      setHwInstructions('');
      setHwAttachment('');
      setHwModelCorrection('');
      setShowCreateHw(false);
      setStatusMsg(t('Devoir publié avec succès.', 'Homework published successfully.'));
    } catch {
      setStatusMsg(
        t('Impossible de publier le devoir pour le moment.', 'Could not publish homework right now.')
      );
    }
  };

  const handleSendHomeworkQueue = async (hw: VokamHomework) => {
    if (!user) return;
    const recipients = submissions
      .filter((s) => s.homeworkId === hw.id && s.parentWhatsapp.trim().length >= 8)
      .map((s) => ({
        id: `rcp_${s.id}`,
        studentId: s.studentId,
        studentName: s.studentName,
        parentLabel: buildParentRelationLabel(s.studentName, 'parent', lang),
        phone: s.parentWhatsapp,
        parentLang: lang,
        message: buildHomeworkQueueMessage({
          lang,
          studentName: s.studentName,
          title: hw.title,
          subject: hw.subject,
          dueDateIso: hw.dueDateIso,
        }),
        status: 'pending' as const,
      }));
    try {
      const queue = await createWhatsAppQueue({
        kind: 'homework',
        title: t(`Devoir : ${hw.title}`, `Homework: ${hw.title}`),
        teacherId: user.uid,
        teacherName: profile?.displayName || 'Enseignant',
        recipients,
      });
      onOpenQueue(queue);
    } catch {
      setStatusMsg(
        t('Impossible de créer la file WhatsApp pour le moment.', 'Could not create the WhatsApp queue right now.')
      );
    }
  };

  const handleSubmitHomework = async (hw: VokamHomework) => {
    if (!user) return;
    const payload: Omit<VokamHomeworkSubmission, 'id' | 'submittedAtMs'> = {
      homeworkId: hw.id,
      studentId: user.uid,
      studentName: studentDisplayName,
      parentWhatsapp: subParentPhone.trim(),
      answerText: subText.trim(),
      photoDataUrl: subPhoto,
      voiceNoteLabel: subVoiceLabel,
      annotatedNote: '',
      aiPreGradeText: '',
      aiPreGradeScore: null,
      gradeOutOf20: null,
      teacherComment: '',
      status: 'submitted',
    };
    try {
      const saved = await submitHomework(payload);
      setSubmissions((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)]);
      setStatusMsg(t('Réponse envoyée au professeur.', 'Answer sent to your teacher.'));
    } catch {
      enqueueOfflineItem('homework_submission', payload);
      setStatusMsg(
        t(
          'Hors ligne : votre devoir sera envoyé automatiquement au retour du réseau.',
          'Offline: your homework will be sent automatically once you are back online.'
        )
      );
    }
    setActiveHwId(null);
    setSubText('');
    setSubPhoto('');
    setSubVoiceLabel('');
  };

  const handleAiPreGrade = async (hw: VokamHomework, sub: VokamHomeworkSubmission) => {
    setPregradingId(sub.id);
    try {
      const res = await fetch('/api/ai/pregrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          subject: hw.subject,
          instructions: hw.instructions,
          modelCorrection: hw.modelCorrection,
          studentAnswer: sub.answerText || sub.voiceNoteLabel || '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.feedback) {
        const score = typeof data.suggestedScore === 'number' ? data.suggestedScore : null;
        await gradeHomeworkSubmission(sub.id, {
          aiPreGradeText: data.feedback,
          aiPreGradeScore: score,
        });
        setSubmissions((prev) =>
          prev.map((x) =>
            x.id === sub.id ? { ...x, aiPreGradeText: data.feedback, aiPreGradeScore: score } : x
          )
        );
        if (score !== null) setGradeValue(String(score));
        setGradeComment(data.feedback);
      }
    } catch {
      setStatusMsg(
        t('Pré-correction IA indisponible pour le moment.', 'AI pre-grading unavailable right now.')
      );
    } finally {
      setPregradingId(null);
    }
  };

  const handleSaveGrade = async (hw: VokamHomework, sub: VokamHomeworkSubmission) => {
    const score = Math.max(0, Math.min(20, Number(gradeValue) || 0));
    try {
      await gradeHomeworkSubmission(sub.id, {
        gradeOutOf20: score,
        teacherComment: gradeComment.trim(),
        annotatedNote: annotatedNote.trim(),
        status: 'graded',
      });
      setSubmissions((prev) =>
        prev.map((x) =>
          x.id === sub.id
            ? {
                ...x,
                gradeOutOf20: score,
                teacherComment: gradeComment.trim(),
                annotatedNote: annotatedNote.trim(),
                status: 'graded',
              }
            : x
        )
      );
      setGradingSubId(null);
      setStatusMsg(t('Note validée et enregistrée.', 'Grade validated and saved.'));

      if (user && sub.parentWhatsapp.trim().length >= 8) {
        const q = await createWhatsAppQueue({
          kind: 'homework',
          title: t(`Note devoir : ${hw.title}`, `Homework grade: ${hw.title}`),
          teacherId: user.uid,
          teacherName: profile?.displayName || 'Enseignant',
          recipients: [
            {
              id: `grd_${sub.id}`,
              studentId: sub.studentId,
              studentName: sub.studentName,
              parentLabel: buildParentRelationLabel(sub.studentName, 'parent', lang),
              phone: sub.parentWhatsapp,
              parentLang: lang,
              message:
                lang === 'en'
                  ? `Hello, ${sub.studentName} received ${score}/20 for "${hw.title}" (${hw.subject}).${gradeComment ? ` Teacher note: ${gradeComment}` : ''}`
                  : `Bonjour, ${sub.studentName} a obtenu ${score}/20 au devoir « ${hw.title} » (${hw.subject}).${gradeComment ? ` Appréciation : ${gradeComment}` : ''}`,
              status: 'pending',
            },
          ],
        });
        onOpenQueue(q);
      }
    } catch {
      setStatusMsg(
        t('Impossible d’enregistrer la note pour le moment.', 'Could not save the grade right now.')
      );
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !exTitle.trim()) return;
    try {
      const trn = trainings.find((x) => x.id === exTrainingId);
      const created = await createFinalExam({
        trainingId: exTrainingId || 'general',
        trainingTitle: trn?.title || exTitle.trim(),
        teacherId: user.uid,
        teacherName: profile?.displayName || user.displayName || 'Formateur',
        title: exTitle.trim(),
        durationMinutes: Math.max(5, Number(exDurationMin) || 20),
        passScoreOutOf20: Math.max(10, Math.min(20, Number(exPassScore) || 12)),
        mcq: exQ1.trim()
          ? [{ question: exQ1.trim(), options: [exQ1A.trim() || 'A', exQ1B.trim() || 'B'], correctIndex: exQ1Correct }]
          : [],
        openPrompt: exOpenPrompt.trim(),
        practicalPrompt: exPracticalPrompt.trim(),
      });
      setExams((prev) => [created, ...prev]);
      setShowCreateExam(false);
      setExTitle('');
      setExQ1('');
      setExOpenPrompt('');
      setExPracticalPrompt('');
      setStatusMsg(t('Examen final créé.', 'Final exam created.'));
    } catch {
      setStatusMsg(
        t('Impossible de créer l’examen pour le moment.', 'Could not create the exam right now.')
      );
    }
  };

  const startExam = (exam: VokamFinalExam) => {
    const existing = attempts.find(
      (a) => a.examId === exam.id && a.studentId === user?.uid && a.status === 'in_progress'
    );
    setActiveExam(exam);
    setExamMcqAnswers(existing?.mcqAnswers || exam.mcq.map(() => -1));
    setExamOpenAnswer(existing?.openAnswer || '');
    setExamPracticalAnswer(existing?.practicalAnswer || '');
    setExamParentPhone(existing?.parentWhatsapp || effectiveChild?.parentWhatsapp || '+237');
    setSecondsLeft(exam.durationMinutes * 60);
    setLastAutosaveLabel('');
  };

  const submitFinalExam = async () => {
    if (!activeExam || !user) return;
    try {
      const mcqTotal = activeExam.mcq.length;
      const mcqCorrect = activeExam.mcq.reduce(
        (sum, q, idx) => sum + (examMcqAnswers[idx] === q.correctIndex ? 1 : 0),
        0
      );
      const autoOnlyScore =
        mcqTotal > 0 ? Math.round((mcqCorrect / mcqTotal) * 20 * 10) / 10 : null;
      const needsManual = Boolean(activeExam.openPrompt || activeExam.practicalPrompt);
      const canFinalizeNow = isTeacherOrAdmin && !needsManual;
      const finalScore = canFinalizeNow ? autoOnlyScore : null;
      const passed =
        canFinalizeNow && finalScore !== null && finalScore >= activeExam.passScoreOutOf20;
      let certCode: string | undefined;

      if (canFinalizeNow && passed) {
        const cert = await issueCertificate({
          studentId: user.uid,
          studentName: studentDisplayName,
          trainingId: activeExam.trainingId,
          trainingTitle: activeExam.trainingTitle,
          teacherName: activeExam.teacherName,
          scoreOutOf20: finalScore,
        });
        certCode = cert.code;
        downloadCertificatePng(cert, lang);
      }

      const attempt: VokamFinalExamAttempt = {
        id: `att_${activeExam.id}_${user.uid}`,
        examId: activeExam.id,
        trainingId: activeExam.trainingId,
        trainingTitle: activeExam.trainingTitle,
        studentId: user.uid,
        studentName: studentDisplayName,
        parentWhatsapp: examParentPhone.trim(),
        mcqAnswers: examMcqAnswers,
        openAnswer: examOpenAnswer.trim(),
        practicalAnswer: examPracticalAnswer.trim(),
        mcqScore: mcqCorrect,
        finalScoreOutOf20: finalScore,
        status: canFinalizeNow ? (passed ? 'passed' : 'remedial') : 'submitted',
        certificateCode: certCode,
        updatedAtMs: Date.now(),
      };
      await saveFinalExamAttempt(attempt);
      setAttempts((prev) => [attempt, ...prev.filter((a) => a.id !== attempt.id)]);
      setActiveExam(null);

      if (canFinalizeNow && finalScore !== null && examParentPhone.trim().length >= 8) {
        const q = await createWhatsAppQueue({
          kind: 'exam_result',
          title: t(`Résultat : ${activeExam.title}`, `Result: ${activeExam.title}`),
          teacherId: activeExam.teacherId,
          teacherName: activeExam.teacherName,
          recipients: [
            {
              id: `exr_${attempt.id}`,
              studentId: user.uid,
              studentName: attempt.studentName,
              parentLabel: buildParentRelationLabel(attempt.studentName, 'parent', lang),
              phone: examParentPhone.trim(),
              parentLang: lang,
              message: buildExamResultQueueMessage({
                lang,
                studentName: attempt.studentName,
                examTitle: activeExam.title,
                scoreOutOf20: finalScore,
                passed,
                certCode,
              }),
              status: 'pending',
            },
          ],
        });
        onOpenQueue(q);
      }

      setStatusMsg(
        !canFinalizeNow
          ? mcqTotal > 0
            ? t(
                `Examen soumis pour validation par votre formateur (QCM pré-évalué : ${mcqCorrect}/${mcqTotal}).`,
                `Exam submitted for teacher validation (MCQ pre-check: ${mcqCorrect}/${mcqTotal}).`
              )
            : t(
                'Examen soumis pour correction manuelle par le formateur.',
                'Exam submitted for manual grading.'
              )
          : passed
          ? t(
              `Bravo ! Examen réussi (${finalScore}/20). Certificat généré !`,
              `Congrats! Exam passed (${finalScore}/20). Certificate issued!`
            )
          : t(
              `Score : ${finalScore}/20. Une séance de rattrapage est recommandée.`,
              `Score: ${finalScore}/20. A catch-up session is recommended.`
            )
      );
    } catch {
      setStatusMsg(
        t(
          'Impossible d’envoyer l’examen pour le moment. Vérifiez votre connexion.',
          'Could not submit the exam right now. Check your connection.'
        )
      );
    }
  };

  submitFinalExamRef.current = () => {
    void submitFinalExam();
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t('Devoirs & Examens finaux', 'Homework & Final Exams')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'Envoi différé sans internet, correction guidée et certificats automatiques.',
              'Works offline with automatic sync, guided grading, and automatic certificates.'
            )}
          </p>
        </div>
        {studentAverageOutOf20 !== null && (
          <div className="rounded-xl bg-[#0D1B32] dark:bg-[#163E8A] text-[#FAF9F5] px-4 py-2.5 text-center shadow-sm">
            <div className="text-[11px] uppercase tracking-wider opacity-90">
              {t('Moyenne devoirs', 'Homework avg')}
            </div>
            <div className="text-xl font-black">{studentAverageOutOf20}/20</div>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-800 dark:text-blue-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setTab('homework')}
          className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
            tab === 'homework'
              ? 'bg-[#0D1B32] dark:bg-[#E5A93C] text-[#FAF9F5] dark:text-[#0D1B32] shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          {t('Devoirs', 'Homework')}
        </button>
        <button
          onClick={() => setTab('exams')}
          className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
            tab === 'exams'
              ? 'bg-[#0D1B32] dark:bg-[#E5A93C] text-[#FAF9F5] dark:text-[#0D1B32] shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Award className="w-4 h-4" />
          {t('Examens finaux', 'Final Exams')}
        </button>
      </div>

      {/* Active Timed Exam Mode (AI Disabled!) */}
      {activeExam && (
        <div className="rounded-2xl border-2 border-violet-500 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                <ShieldAlert className="w-4 h-4" />
                {t('Mode examen : Assistant IA désactivé', 'Exam mode: AI Assistant disabled')}
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                {activeExam.title}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {lastAutosaveLabel && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  {t(`Sauvegardé ${lastAutosaveLabel}`, `Saved ${lastAutosaveLabel}`)}
                </span>
              )}
              <div className="rounded-xl bg-slate-900 dark:bg-violet-600 text-white px-3.5 py-2 font-mono font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                {formatTimer(secondsLeft)}
              </div>
            </div>
          </div>

          {activeExam.mcq.map((q, idx) => (
            <div key={idx} className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
              <p className="font-bold text-slate-900 dark:text-white">
                {idx + 1}. {q.question}
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() =>
                      setExamMcqAnswers((prev) => {
                        const copy = [...prev];
                        copy[idx] = optIdx;
                        return copy;
                      })
                    }
                    className={`text-left px-3.5 py-2.5 rounded-xl border text-sm font-medium transition ${
                      examMcqAnswers[idx] === optIdx
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {activeExam.openPrompt && (
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                {t('Question ouverte', 'Open question')} : {activeExam.openPrompt}
              </label>
              <textarea
                rows={4}
                value={examOpenAnswer}
                onChange={(e) => setExamOpenAnswer(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          )}

          {activeExam.practicalPrompt && (
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                {t('Projet / pratique', 'Practical / project')} : {activeExam.practicalPrompt}
              </label>
              <textarea
                rows={3}
                value={examPracticalAnswer}
                onChange={(e) => setExamPracticalAnswer(e.target.value)}
                placeholder={t('Lien ou description de votre réalisation...', 'Link or description of your work...')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t('WhatsApp du parent (pour recevoir le résultat)', 'Parent WhatsApp (to receive result)')}
            </label>
            <input
              value={examParentPhone}
              onChange={(e) => setExamParentPhone(e.target.value)}
              placeholder="+237 6XX XX XX XX"
              className="w-full sm:w-72 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={submitFinalExam}
              className="px-6 py-3 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] font-bold text-sm shadow transition-colors cursor-pointer"
            >
              {t('Terminer et envoyer', 'Submit exam')}
            </button>
            <button
              onClick={() => setActiveExam(null)}
              className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              {t('Quitter sans valider', 'Exit without submitting')}
            </button>
          </div>
        </div>
      )}

      {/* HOMEWORK TAB */}
      {tab === 'homework' && !activeExam && (
        <div className="space-y-5">
          {isTeacherOrAdmin && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowCreateHw((v) => !v)}
                className="px-4 py-2.5 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-sm font-bold flex items-center gap-2 shadow transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('Créer un devoir', 'Create homework')}
              </button>
            </div>
          )}

          {showCreateHw && isTeacherOrAdmin && (
            <form
              onSubmit={handleCreateHomework}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  placeholder={t('Titre du devoir', 'Homework title')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
                <input
                  value={hwSubject}
                  onChange={(e) => setHwSubject(e.target.value)}
                  placeholder={t('Matière ou formation', 'Subject or training')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
                <select
                  value={hwTargetType}
                  onChange={(e) => {
                    const next = e.target.value as 'student' | 'group' | 'all';
                    setHwTargetType(next);
                    if (next === 'all') setHwTargetLabel('');
                  }}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                >
                  <option value="all">{t('Toute la classe', 'Whole class')}</option>
                  <option value="group">{t('Un petit groupe', 'Small group')}</option>
                  <option value="student">{t('Un élève', 'Single student')}</option>
                </select>
                <input
                  type="date"
                  value={hwDueDate}
                  onChange={(e) => setHwDueDate(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
              </div>
              {hwTargetType !== 'all' && (
                <input
                  value={hwTargetLabel}
                  onChange={(e) => setHwTargetLabel(e.target.value)}
                  placeholder={
                    hwTargetType === 'group'
                      ? t('Nom du groupe ciblé (ex: Terminale Maths)', 'Target group name')
                      : t('Nom de l’élève ciblé', 'Target student name')
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
              )}
              <textarea
                rows={3}
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder={t('Consignes détaillées...', 'Detailed instructions...')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  value={hwAttachment}
                  onChange={(e) => setHwAttachment(e.target.value)}
                  placeholder={t('Lien photo ou PDF (optionnel)', 'Photo or PDF link (optional)')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
                <input
                  value={hwModelCorrection}
                  onChange={(e) => setHwModelCorrection(e.target.value)}
                  placeholder={t('Correction modèle (visible après date limite)', 'Model solution (shown after deadline)')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm"
              >
                {t('Publier le devoir', 'Publish homework')}
              </button>
            </form>
          )}

          {homeworkList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              {t('Aucun devoir publié pour le moment.', 'No homework published yet.')}
            </div>
          ) : (
            <div className="space-y-4">
              {homeworkList.map((hw) => {
                const hwSubs = submissions.filter((s) => s.homeworkId === hw.id);
                const mySub = hwSubs.find((s) => s.studentId === user?.uid);
                const isPastDue = new Date(hw.dueDateIso).getTime() < Date.now();
                return (
                  <div
                    key={hw.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400">
                          <span>{hw.subject}</span>
                          <span>•</span>
                          <span>{hw.targetLabel}</span>
                          <span>•</span>
                          <span>
                            {t('Pour le', 'Due')} {formatVokamDate(hw.dueDateIso, lang)}
                          </span>
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                          {hw.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                          {hw.instructions}
                        </p>
                        {hw.attachmentUrl && (
                          <a
                            href={hw.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 mt-2 hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {t('Ouvrir la pièce jointe', 'Open attachment')}
                          </a>
                        )}
                      </div>
                      {isTeacherOrAdmin && (
                        <button
                          onClick={() => handleSendHomeworkQueue(hw)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {t('Notifier parents', 'Notify parents')}
                        </button>
                      )}
                    </div>

                    {hw.modelCorrection && (isPastDue || isTeacherOrAdmin) && (
                      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                        <strong>{t('Correction modèle :', 'Model solution:')}</strong> {hw.modelCorrection}
                      </div>
                    )}

                    {/* Student answer panel */}
                    {!isTeacherOrAdmin && (
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                        {mySub ? (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-sm space-y-1">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                              <span>
                                {mySub.status === 'graded'
                                  ? t(`Noté : ${mySub.gradeOutOf20}/20`, `Graded: ${mySub.gradeOutOf20}/20`)
                                  : t('Devoir rendu', 'Submitted')}
                              </span>
                              <span className="text-xs text-blue-600">{mySub.voiceNoteLabel}</span>
                            </div>
                            {mySub.answerText && <p className="text-slate-600 dark:text-slate-300">{mySub.answerText}</p>}
                            {mySub.teacherComment && (
                              <p className="text-violet-700 dark:text-violet-300 text-xs">
                                <strong>{t('Professeur :', 'Teacher:')}</strong> {mySub.teacherComment}
                              </p>
                            )}
                          </div>
                        ) : activeHwId === hw.id ? (
                          <div className="space-y-3">
                            <textarea
                              rows={3}
                              value={subText}
                              onChange={(e) => setSubText(e.target.value)}
                              placeholder={t('Écris ta réponse ici...', 'Write your answer here...')}
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                            />
                            <div className="flex flex-wrap gap-2 items-center">
                              <label className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {t('Photo', 'Photo')}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleCompressPhoto(f);
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={toggleVoiceNote}
                                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border ${
                                  isRecordingVoice
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'border-slate-300 dark:border-slate-700'
                                }`}
                              >
                                <Mic className="w-3.5 h-3.5" />
                                {isRecordingVoice
                                  ? t('Arrêter', 'Stop')
                                  : t('Note vocale', 'Voice note')}
                              </button>
                              <input
                                value={subParentPhone}
                                onChange={(e) => setSubParentPhone(e.target.value)}
                                placeholder={t('WhatsApp parent', 'Parent WhatsApp')}
                                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                              />
                            </div>
                            {subPhoto && (
                              <div className="text-xs text-emerald-600 flex items-center gap-1">
                                <ImageIcon className="w-3.5 h-3.5" />
                                {t('Photo jointe', 'Photo attached')}
                              </div>
                            )}
                            {subVoiceLabel && <div className="text-xs text-blue-600">{subVoiceLabel}</div>}
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleSubmitHomework(hw)}
                                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold"
                              >
                                {t('Envoyer ma réponse', 'Submit answer')}
                              </button>
                              <button
                                onClick={() => setActiveHwId(null)}
                                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                              >
                                {t('Annuler', 'Cancel')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setActiveHwId(hw.id)}
                            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                          >
                            {t('Répondre au devoir', 'Submit homework')}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Teacher grading list */}
                    {isTeacherOrAdmin && hwSubs.length > 0 && (
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t(`Copies reçues (${hwSubs.length})`, `Submissions (${hwSubs.length})`)}
                        </div>
                        {hwSubs.map((sub) => (
                          <div
                            key={sub.id}
                            className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-2 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {sub.studentName}
                              </span>
                              <div className="flex items-center gap-2">
                                {sub.gradeOutOf20 !== null && (
                                  <span className="text-xs font-bold text-emerald-600">
                                    {sub.gradeOutOf20}/20
                                  </span>
                                )}
                                <button
                                  onClick={() => handleAiPreGrade(hw, sub)}
                                  disabled={pregradingId === sub.id}
                                  className="px-2.5 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold flex items-center gap-1"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  {pregradingId === sub.id
                                    ? '...'
                                    : t('Pré-correction IA', 'AI pre-grade')}
                                </button>
                                <button
                                  onClick={() => {
                                    setGradingSubId(sub.id);
                                    setGradeValue(String(sub.gradeOutOf20 ?? sub.aiPreGradeScore ?? 14));
                                    setGradeComment(sub.teacherComment || sub.aiPreGradeText || '');
                                    setAnnotatedNote(sub.annotatedNote || '');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                                >
                                  {t('Noter / Valider', 'Grade / Validate')}
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">{sub.answerText}</p>
                            {sub.aiPreGradeText && (
                              <p className="text-xs text-violet-700 dark:text-violet-300">
                                <strong>{t('Suggestion IA (à valider) :', 'AI suggestion (review):')}</strong>{' '}
                                {sub.aiPreGradeText}
                              </p>
                            )}
                            {gradingSubId === sub.id && (
                              <div className="grid sm:grid-cols-3 gap-2 pt-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={20}
                                  step={0.5}
                                  value={gradeValue}
                                  onChange={(e) => setGradeValue(e.target.value)}
                                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                                />
                                <input
                                  value={gradeComment}
                                  onChange={(e) => setGradeComment(e.target.value)}
                                  placeholder={t('Appréciation', 'Comment')}
                                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                                />
                                <input
                                  value={annotatedNote}
                                  onChange={(e) => setAnnotatedNote(e.target.value)}
                                  placeholder={t('Annotation sur la copie', 'Note on copy')}
                                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                                />
                                <button
                                  onClick={() => handleSaveGrade(hw, sub)}
                                  className="rounded-lg bg-emerald-600 text-white text-xs font-bold py-1.5"
                                >
                                  {t('Valider note', 'Save grade')}
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FINAL EXAMS TAB */}
      {tab === 'exams' && !activeExam && (
        <div className="space-y-5">
          {isTeacherOrAdmin && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowCreateExam((v) => !v)}
                className="px-4 py-2.5 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-sm font-bold flex items-center gap-2 shadow transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('Créer un examen final', 'Create final exam')}
              </button>
            </div>
          )}

          {showCreateExam && isTeacherOrAdmin && (
            <form
              onSubmit={handleCreateExam}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  placeholder={t('Titre de l’examen', 'Exam title')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <select
                  value={exTrainingId}
                  onChange={(e) => setExTrainingId(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="general">{t('Formation générale', 'General training')}</option>
                  {trainings.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.title}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={exDurationMin}
                  onChange={(e) => setExDurationMin(e.target.value)}
                  placeholder={t('Durée (min)', 'Duration (min)')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={exPassScore}
                  onChange={(e) => setExPassScore(e.target.value)}
                  placeholder={t('Note de passage /20', 'Pass mark /20')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <input
                value={exQ1}
                onChange={(e) => setExQ1(e.target.value)}
                placeholder={t('Question QCM (ex: Quelle balise HTML définit un lien ?)', 'MCQ question')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <div className="grid sm:grid-cols-3 gap-2">
                <input
                  value={exQ1A}
                  onChange={(e) => setExQ1A(e.target.value)}
                  placeholder={t('Choix A', 'Option A')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <input
                  value={exQ1B}
                  onChange={(e) => setExQ1B(e.target.value)}
                  placeholder={t('Choix B', 'Option B')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <select
                  value={exQ1Correct}
                  onChange={(e) => setExQ1Correct(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value={0}>{t('Bonne réponse : A', 'Correct: A')}</option>
                  <option value={1}>{t('Bonne réponse : B', 'Correct: B')}</option>
                </select>
              </div>
              <input
                value={exOpenPrompt}
                onChange={(e) => setExOpenPrompt(e.target.value)}
                placeholder={t('Question ouverte (optionnelle)', 'Open question (optional)')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <input
                value={exPracticalPrompt}
                onChange={(e) => setExPracticalPrompt(e.target.value)}
                placeholder={t('Consigne projet final (optionnelle)', 'Practical project prompt (optional)')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold"
              >
                {t('Publier l’examen', 'Publish exam')}
              </button>
            </form>
          )}

          {exams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              {t('Aucun examen final disponible pour le moment.', 'No final exams available yet.')}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {exams.map((ex) => {
                const myAttempt = attempts.find((a) => a.examId === ex.id && a.studentId === user?.uid);
                return (
                  <div
                    key={ex.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div>
                      <div className="text-xs font-bold text-violet-600 dark:text-violet-400">
                        {ex.trainingTitle}
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                        {ex.title}
                      </h3>
                      <div className="text-xs text-slate-500 mt-2 flex flex-wrap gap-3">
                        <span>{ex.durationMinutes} min</span>
                        <span>
                          {t(`Passage : ${ex.passScoreOutOf20}/20`, `Pass: ${ex.passScoreOutOf20}/20`)}
                        </span>
                        <span>{ex.mcq.length} QCM</span>
                      </div>
                      {myAttempt && (
                        <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs">
                          <strong>
                            {myAttempt.status === 'passed'
                              ? t(`Réussi (${myAttempt.finalScoreOutOf20}/20)`, `Passed (${myAttempt.finalScoreOutOf20}/20)`)
                              : myAttempt.status === 'remedial'
                              ? t(`Rattrapage proposé (${myAttempt.finalScoreOutOf20}/20)`, `Catch-up suggested (${myAttempt.finalScoreOutOf20}/20)`)
                              : myAttempt.status === 'invalidated'
                              ? t('Tentative annulée par l’admin', 'Attempt invalidated by admin')
                              : t('En cours / soumis', 'In progress / submitted')}
                          </strong>
                          {myAttempt.certificateCode && (
                            <div className="text-emerald-600 font-mono mt-1">
                              {t('Certificat :', 'Certificate:')} {myAttempt.certificateCode}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => startExam(ex)}
                      className="w-full py-2.5 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <BookOpenCheck className="w-4 h-4" />
                      {myAttempt?.status === 'in_progress'
                        ? t('Reprendre l’examen', 'Resume exam')
                        : t('Passer l’examen (IA coupée)', 'Start exam (AI off)')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
