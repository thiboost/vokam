import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  FileText,
  Globe,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PenLine,
  RotateCcw,
  Send,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { ExportMenuButton } from './ExportMenuButton';
import { VokamAiLogo } from './VokamAiLogo';
import { exportAiMarkdown, exportAiPdf } from '../lib/exportService';
import { useLanguage } from '../contexts/LanguageContext';
import type { Course, UserRole } from '../types';

interface WebSource {
  url: string;
  title: string;
}

interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: WebSource[];
}

function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface SavoirIAPanelProps {
  userId: string;
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (courseId: string) => void;
  effectiveRole: UserRole;
  disabledDuringExam?: boolean;
  concoursContext?: string;
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0C2340] dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 font-mono text-[12px] text-sky-900 dark:text-sky-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;
    if (trimmed.startsWith('### ')) {
      return (
        <h4 key={i} className="font-semibold font-display text-sm text-[#0C2340] dark:text-sky-100 mt-2">
          {renderInline(trimmed.slice(4))}
        </h4>
      );
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h3 key={i} className="font-semibold font-display text-[15px] text-[#0C2340] dark:text-sky-100 mt-2.5">
          {renderInline(trimmed.slice(3))}
        </h3>
      );
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
          <span className="flex-1">{renderInline(trimmed.slice(2))}</span>
        </div>
      );
    }
    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (numMatch) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-300 mt-0.5 shrink-0">
            {numMatch[1]}
          </span>
          <span className="flex-1">{renderInline(numMatch[2])}</span>
        </div>
      );
    }
    return <p key={i}>{renderInline(line)}</p>;
  });
}

function getStorageKey(userId: string): string {
  return `vokam_ai_history_${userId || 'anon'}`;
}

function getDraftStorageKey(userId: string): string {
  return `vokam_ai_draft_${userId || 'anon'}`;
}

function sanitizeTxtFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  if (!cleaned) return 'redaction-vokam.txt';
  return cleaned.toLowerCase().endsWith('.txt') ? cleaned : `${cleaned}.txt`;
}

export function SavoirIAPanel({
  userId,
  courses,
  activeCourse,
  onSelectCourse,
  effectiveRole,
  disabledDuringExam = false,
  concoursContext = '',
}: SavoirIAPanelProps) {
  const { lang, t } = useLanguage();
  const isTeacher = effectiveRole === 'teacher';

  const [mode, setMode] = useState<'chat' | 'writer'>('chat');

  // --- Chat state (saved in browser localStorage) ---
  const [messages, setMessages] = useState<AIMessage[]>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(userId));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as AIMessage[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // --- AI Writing Studio state (saved in browser localStorage) ---
  const [writePrompt, setWritePrompt] = useState('');
  const [docType, setDocType] = useState('dissertation / essai');
  const [writeTone, setWriteTone] = useState('clair et structuré');
  const [writingBusy, setWritingBusy] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [copiedDoc, setCopiedDoc] = useState(false);
  const [editorText, setEditorText] = useState<string>(() => {
    try {
      return localStorage.getItem(getDraftStorageKey(userId)) || '';
    } catch {
      return '';
    }
  });
  const [fileName, setFileName] = useState<string>('redaction-vokam.txt');

  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(userId), JSON.stringify(messages.slice(-60)));
    } catch {
      // ignore storage errors
    }
  }, [messages, userId]);

  useEffect(() => {
    try {
      localStorage.setItem(getDraftStorageKey(userId), editorText);
    } catch {
      // ignore storage errors
    }
  }, [editorText, userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const suggestions = isTeacher
    ? lang === 'en'
      ? [
          'Build a 45-minute lesson plan',
          'Create 3 quick quiz questions',
          'Draft supportive feedback for a student',
          'Suggest a progressive exercise out of 20',
        ]
      : [
          'Propose un plan de séance de 45 minutes',
          'Génère 3 questions courtes pour un QCM',
          'Rédige une appréciation bienveillante',
          'Suggère un exercice progressif noté sur 20',
        ]
    : concoursContext
    ? [
        `Donne-moi un plan de 7 jours pour ${concoursContext}`,
        `Crée 3 QCM d’entraînement pour ${concoursContext}`,
        `Quelles sont les erreurs fréquentes pour ${concoursContext} ?`,
        'Résume les points essentiels à retenir',
      ]
    : lang === 'en'
    ? [
        'Explain this lesson simply with one example',
        'Create a quick 3-question quiz to review',
        'Guide me step by step on my homework',
        'Summarize the key takeaways for my exam',
      ]
    : [
        'Explique-moi ce cours simplement avec un exemple',
        'Crée un quiz rapide de 3 questions',
        'Guide-moi étape par étape sur mon exercice',
        'Résume les points essentiels à retenir',
      ];

  const handleSend = async (rawPrompt?: string) => {
    const text = (rawPrompt ?? input).trim();
    if (!text || sending || disabledDuringExam) return;
    setError(null);
    setInput('');

    const userMsg: AIMessage = { id: `u_${Date.now()}`, role: 'user', text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const endpoint = webSearch ? '/api/ai/search' : '/api/ai/chat';
      const body = webSearch
        ? {
            query: text,
            courseTitle: activeCourse?.title || concoursContext || 'Vokam',
            lang,
          }
        : {
            message: text,
            history: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
            courseTitle: activeCourse?.title || concoursContext || 'Vokam',
            courseSubject: activeCourse?.subject || '',
            role: effectiveRole,
            lang,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        reply?: string;
        text?: string;
        answer?: string;
        sources?: WebSource[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || t('Réponse momentanément indisponible.', 'Response temporarily unavailable.'));
      }
      const reply = (data.reply || data.answer || data.text || '').trim();
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: reply || t('Je n’ai pas pu formuler de réponse.', 'I could not generate a response.'),
          sources: Array.isArray(data.sources) ? data.sources : [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Erreur de connexion.', 'Connection error.'));
    } finally {
      setSending(false);
    }
  };

  const handleGenerateDraft = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = writePrompt.trim();
    if (!prompt || writingBusy || disabledDuringExam) return;
    setWriteError(null);
    setWritingBusy(true);
    try {
      const res = await fetch('/api/ai/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          docType,
          tone: writeTone,
          lang,
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        suggestedFilename?: string;
        error?: string;
      };
      if (!res.ok || !data.text) {
        throw new Error(data.error || t('Impossible de générer ce texte.', 'Could not generate this text.'));
      }
      setEditorText(data.text);
      if (data.suggestedFilename) {
        setFileName(data.suggestedFilename);
      }
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : t('Erreur de génération.', 'Generation error.'));
    } finally {
      setWritingBusy(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!editorText.trim()) return;
    const safeName = sanitizeTxtFilename(fileName);
    const blob = new Blob([editorText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyDraft = async () => {
    if (!editorText.trim()) return;
    try {
      await navigator.clipboard.writeText(editorText);
      setCopiedDoc(true);
      setTimeout(() => setCopiedDoc(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    if (listening) {
      setListening(false);
      return;
    }
    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      rec.lang = lang === 'en' ? 'en-US' : 'fr-FR';
      rec.interimResults = false;
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          if (mode === 'writer') setWritePrompt((p) => (p ? `${p} ${transcript}` : transcript));
          else setInput((p) => (p ? `${p} ${transcript}` : transcript));
        }
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const speakMessage = (msg: AIMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speakingId === msg.id) {
      setSpeakingId(null);
      return;
    }
    const utter = new SpeechSynthesisUtterance(msg.text.replace(/[*#`]/g, ''));
    utter.lang = lang === 'en' ? 'en-US' : 'fr-FR';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const handleClearHistory = () => {
    setMessages([]);
    try {
      localStorage.removeItem(getStorageKey(userId));
    } catch {
      // ignore
    }
  };

  if (disabledDuringExam) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="font-display font-bold text-lg text-amber-900 dark:text-amber-100">
          {t('Assistant IA temporairement suspendu', 'AI Assistant temporarily paused')}
        </h3>
        <p className="text-sm text-amber-800 dark:text-amber-200">
          {t('L’assistant est désactivé pendant un examen surveillé.', 'The assistant is disabled during a proctored exam.')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with custom VokamAiLogo + Chat / Rédaction IA switcher */}
      <div className="rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <VokamAiLogo size={42} />
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#0C2340] dark:text-white truncate" data-no-translate="true">
              Assistant IA Vokam
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Conversations sauvegardées dans votre navigateur', 'Conversations saved in your browser')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'chat'
                  ? 'bg-white dark:bg-sky-600 text-sky-700 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-sky-200 hover:text-[#0C2340]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {t('Discussion', 'Chat')}
            </button>
            <button
              type="button"
              onClick={() => setMode('writer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'writer'
                  ? 'bg-white dark:bg-sky-600 text-sky-700 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-sky-200 hover:text-[#0C2340]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              {t('Rédaction IA', 'AI Writer')}
            </button>
          </div>

          {courses.length > 0 && mode === 'chat' && (
            <select
              aria-label={t('Cours lié', 'Linked course')}
              value={activeCourse?.id || ''}
              onChange={(e) => onSelectCourse(e.target.value)}
              className="h-9 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-[#0B1B30] px-2.5 text-xs font-medium text-[#0C2340] dark:text-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subject}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {mode === 'writer' ? (
        /* ---------- RÉDACTION IA STUDIO ---------- */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleGenerateDraft}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-[#0C2340] dark:text-white">
                {t('Décrivez votre texte', 'Describe your text')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'Écrivez ce que vous voulez rédiger : le résultat apparaît dans l’éditeur prêt à modifier et à télécharger en fichier texte (.txt).',
                  'Describe what you want to write: edit the generated text right in the editor and download it as a .txt file.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('Type de document', 'Document type')}
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3 text-xs text-[#0C2340] dark:text-white"
                >
                  <option value="dissertation / essai">{t('Dissertation / Essai', 'Essay')}</option>
                  <option value="fiche de révision">{t('Fiche de révision', 'Study sheet')}</option>
                  <option value="lettre de motivation">{t('Lettre de motivation', 'Cover letter')}</option>
                  <option value="résumé de cours">{t('Résumé de cours', 'Lesson summary')}</option>
                  <option value="exposé structuré">{t('Exposé structuré', 'Structured presentation')}</option>
                  <option value="plan d’exercice">{t('Plan de cours / devoir', 'Lesson / homework plan')}</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('Ton', 'Tone')}
                <select
                  value={writeTone}
                  onChange={(e) => setWriteTone(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3 text-xs text-[#0C2340] dark:text-white"
                >
                  <option value="clair et structuré">{t('Clair et structuré', 'Clear & structured')}</option>
                  <option value="académique">{t('Académique', 'Academic')}</option>
                  <option value="simple et pédagogique">{t('Simple et pédagogique', 'Simple & friendly')}</option>
                  <option value="professionnel">{t('Professionnel', 'Professional')}</option>
                </select>
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {t('Ce que vous voulez rédiger', 'What you want to write')}
              <textarea
                rows={5}
                value={writePrompt}
                onChange={(e) => setWritePrompt(e.target.value)}
                placeholder={t(
                  'Ex : Rédige une introduction et un plan détaillé sur les énergies renouvelables en Afrique centrale…',
                  'e.g., Write an introduction and detailed outline on renewable energy in Central Africa…'
                )}
                className="mt-1 w-full rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 py-2.5 text-sm text-[#0C2340] dark:text-white resize-y"
              />
            </label>

            {writeError && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
                {writeError}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={writingBusy || !writePrompt.trim()}
                className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                {writingBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PenLine className="w-4 h-4" />
                )}
                {writingBusy ? t('Rédaction…', 'Writing…') : t('Générer dans l’éditeur', 'Generate in editor')}
              </button>
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={t('Dicter', 'Dictate')}
                className={`w-11 h-11 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                  listening
                    ? 'bg-rose-500 border-rose-500 text-white'
                    : 'border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-[#0B1B30] text-sky-700 dark:text-sky-300'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
          </form>

          {/* Editable document output + filename + Download .txt */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 min-w-0">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {t('Nom du fichier texte (.txt)', 'Text filename (.txt)')}
                </label>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="redaction-vokam.txt"
                  className="w-full h-9 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-[#0B1B30] px-3 text-xs font-mono text-[#0C2340] dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0 sm:pt-5">
                <button
                  type="button"
                  disabled={!editorText.trim()}
                  onClick={() => void handleCopyDraft()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-[#152D4A] text-xs font-semibold text-[#0C2340] dark:text-white hover:bg-sky-50 disabled:opacity-40 cursor-pointer"
                >
                  {copiedDoc ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedDoc ? t('Copié', 'Copied') : t('Copier', 'Copy')}
                </button>
                <button
                  type="button"
                  disabled={!editorText.trim()}
                  onClick={handleDownloadTxt}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t('Télécharger .txt', 'Download .txt')}
                </button>
              </div>
            </div>

            <textarea
              rows={15}
              value={editorText}
              onChange={(e) => setEditorText(e.target.value)}
              placeholder={t(
                'Le texte généré apparaîtra ici. Vous pouvez le modifier librement puis le télécharger au format .txt.',
                'Generated text will appear here. You can edit it freely and download it as a .txt file.'
              )}
              className="w-full rounded-xl border border-sky-200 dark:border-sky-800 bg-[#F8FCFF] dark:bg-[#0B1B30] px-4 py-3 text-sm leading-relaxed text-[#0C2340] dark:text-sky-50 font-sans resize-y min-h-[300px]"
            />

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{editorText.length} {t('caractères', 'characters')} · {editorText.trim() ? editorText.trim().split(/\s+/).length : 0} {t('mots', 'words')}</span>
              <span>{t('Brouillon sauvegardé localement', 'Draft saved locally')}</span>
            </div>
          </div>
        </div>
      ) : (
        /* ---------- CHAT DISCUSSION ---------- */
        <div className="rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 flex flex-col min-h-[520px] max-h-[72vh] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-sky-100 dark:border-sky-900 flex flex-wrap items-center justify-between gap-2 bg-sky-50/60 dark:bg-[#0B1B30]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWebSearch((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  webSearch
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-white dark:bg-[#152D4A] border-sky-200 dark:border-sky-800 text-slate-600 dark:text-sky-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                {t('Recherche web', 'Web search')}
              </button>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Languages className="w-3.5 h-3.5" />
                {lang.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <>
                  <ExportMenuButton
                    label={t('Exporter', 'Export')}
                    options={[
                      {
                        label: 'PDF',
                        format: 'pdf',
                        onSelect: () => exportAiPdf(messages, activeCourse),
                      },
                      {
                        label: 'Markdown (.md)',
                        format: 'md',
                        onSelect: () => exportAiMarkdown(messages, activeCourse),
                      },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-sky-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t('Effacer', 'Clear')}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-5">
                <VokamAiLogo size={54} />
                <div className="space-y-1 max-w-md">
                  <h3 className="font-display font-bold text-lg text-[#0C2340] dark:text-white">
                    {t('Comment puis-je vous aider aujourd’hui ?', 'How can I help you today?')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t(
                      'Posez une question, révisez un QCM ou ouvrez l’onglet « Rédaction IA » pour générer et télécharger un fichier texte.',
                      'Ask a question, practice a quiz, or open the "AI Writer" tab to draft and download a text file.'
                    )}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-xl">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void handleSend(s)}
                      className="text-left px-3.5 py-2.5 rounded-xl bg-sky-50/80 dark:bg-[#152D4A] border border-sky-200 dark:border-sky-800 hover:border-sky-400 text-xs font-medium text-[#0C2340] dark:text-sky-100 cursor-pointer transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-1.5 ${
                      msg.role === 'user'
                        ? 'bg-sky-600 text-white rounded-br-sm'
                        : 'bg-sky-50/80 dark:bg-[#152D4A] border border-sky-200/80 dark:border-sky-800 text-[#0C2340] dark:text-sky-50 rounded-bl-sm'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <div className="space-y-1">{renderFormattedText(msg.text)}</div>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="pt-2 border-t border-sky-200/70 dark:border-sky-700/60 flex flex-wrap gap-1.5">
                        {msg.sources
                          .filter((s) => isSafeExternalUrl(s.url))
                          .slice(0, 4)
                          .map((src) => (
                            <a
                              key={src.url}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#0B1B30] border border-sky-200 dark:border-sky-700 text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span className="max-w-[160px] truncate">{src.title}</span>
                            </a>
                          ))}
                      </div>
                    )}

                    {msg.role === 'assistant' && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => speakMessage(msg)}
                          aria-label={t('Écouter', 'Listen')}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                            speakingId === msg.id ? 'text-sky-600' : 'text-slate-400 hover:text-sky-600'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          {speakingId === msg.id ? t('Lecture…', 'Speaking…') : t('Écouter', 'Listen')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-sky-700 dark:text-sky-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('Rédaction en cours…', 'Thinking…')}
              </div>
            )}
            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                {error}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 border-t border-sky-100 dark:border-sky-900 bg-white dark:bg-[#0E2038] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={t('Message vocal', 'Voice message')}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                listening
                  ? 'bg-rose-500 border-rose-500 text-white'
                  : 'border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                webSearch
                  ? t('Rechercher sur le web avec l’IA…', 'Search the web with AI…')
                  : t('Posez une question à Assistant IA Vokam…', 'Ask Vokam AI Assistant…')
              }
              className="flex-1 h-10 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 text-sm text-[#0C2340] dark:text-white"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label={t('Envoyer', 'Send')}
              className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{t('Envoyer', 'Send')}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
