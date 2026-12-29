import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  FileCode,
  FileText,
  Globe,
  Languages,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { ExportMenuButton } from './ExportMenuButton';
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

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;

    if (trimmed.startsWith('### ')) {
      return (
        <h4 key={i} className="font-semibold font-display text-sm text-slate-900 dark:text-slate-100 mt-2">
          {renderInline(trimmed.slice(4))}
        </h4>
      );
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h3 key={i} className="font-semibold font-display text-[15px] text-slate-900 dark:text-slate-100 mt-2.5">
          {renderInline(trimmed.slice(3))}
        </h3>
      );
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-violet-600 dark:bg-violet-400 shrink-0" />
          <span className="flex-1">{renderInline(trimmed.slice(2))}</span>
        </div>
      );
    }
    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (numMatch) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 mt-0.5 shrink-0">
            {numMatch[1]}
          </span>
          <span className="flex-1">{renderInline(numMatch[2])}</span>
        </div>
      );
    }
    return <p key={i}>{renderInline(line)}</p>;
  });
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 font-mono text-[12px] text-slate-900 dark:text-blue-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function getStorageKey(userId: string): string {
  return `vokam_ai_history_${userId || 'anon'}`;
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

  const suggestions = isTeacher
    ? lang === 'en'
      ? [
          'Build a 45-minute lesson plan',
          'Create 3 quick end-of-lesson quiz questions',
          'Draft supportive feedback for a student assignment',
          'Suggest a progressive exercise graded out of 20',
        ]
      : [
          'Propose un plan de séance de 45 minutes',
          'Génère 3 questions courtes pour le quiz de fin',
          'Rédige une appréciation de correction bienveillante',
          'Suggère un exercice progressif noté sur 20',
        ]
    : concoursContext
    ? lang === 'en'
      ? [
          `Give me a 7-day study plan for ${concoursContext}`,
          `Create 3 practice MCQ questions for ${concoursContext}`,
          `What are the most common mistakes in ${concoursContext}?`,
          'Summarize the key concepts to remember',
        ]
      : [
          `Donne-moi un plan de 7 jours pour ${concoursContext}`,
          `Crée 3 QCM d'entraînement pour ${concoursContext}`,
          `Quelles sont les erreurs fréquentes au concours ${concoursContext} ?`,
          'Résume les points essentiels à retenir',
        ]
    : lang === 'en'
    ? [
        'Explain this lesson simply with one example',
        'Create a quick 3-question quiz to review',
        'Guide me step by step on my homework without giving the answer',
        'Summarize the key takeaways for my exam',
      ]
    : [
        'Explique-moi ce cours simplement avec un exemple',
        'Crée un quiz rapide de 3 questions pour réviser',
        'Guide-moi étape par étape sans donner la réponse toute faite',
        'Résume les points essentiels à retenir',
      ];

  const [messages, setMessages] = useState<AIMessage[]>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(userId));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as AIMessage[]) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop?: () => void } | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore stop error
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(userId));
      const parsed = raw ? JSON.parse(raw) : [];
      setMessages(Array.isArray(parsed) ? (parsed as AIMessage[]) : []);
    } catch {
      setMessages([]);
    }
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(userId), JSON.stringify(messages.slice(-80)));
    } catch {
      // ignore quota errors
    }
  }, [messages, userId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  if (disabledDuringExam) {
    return (
      <div className="rounded-2xl border-2 border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
        <h3 className="text-lg font-extrabold text-rose-900 dark:text-rose-100">
          {t('Assistant IA Vokam désactivé pendant l’examen', 'Vokam AI Assistant disabled during exam')}
        </h3>
        <p className="text-sm text-rose-800 dark:text-rose-200 max-w-md mx-auto">
          {t(
            'Pour garantir l’équité de l’épreuve, l’assistant est automatiquement coupé jusqu’à la soumission de votre copie.',
            'To keep the exam fair, the assistant is automatically paused until you submit your answers.'
          )}
        </p>
      </div>
    );
  }

  const sendPrompt = async (rawText: string, overrideLang?: 'fr' | 'en') => {
    const clean = rawText.trim();
    if (!clean || loading) return;

    const userMsg: AIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const priorHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: priorHistory,
          role: effectiveRole,
          lang: overrideLang || lang,
          concoursName: concoursContext,
          courseTitle: activeCourse?.title || '',
          courseSubject: activeCourse?.subject || '',
          useWebSearch,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        sources?: WebSource[];
        error?: string;
      };
      if (!res.ok || !data.reply) {
        setError(data.error || t('Assistant IA Vokam n’a pas pu répondre.', 'Vokam AI Assistant could not reply.'));
        return;
      }

      const validSources = Array.isArray(data.sources)
        ? data.sources.filter((s) => s && typeof s.url === 'string' && isSafeExternalUrl(s.url))
        : [];

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
          ...(validSources.length > 0 ? { sources: validSources } : {}),
        },
      ]);
    } catch {
      setError(t('Connexion impossible. Vérifiez votre réseau.', 'Connection failed. Please check your network.'));
    } finally {
      setLoading(false);
    }
  };

  const handleReadAloud = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*#`]/g, ''));
    utter.lang = lang === 'en' ? 'en-US' : 'fr-FR';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const handleTranslateReply = (text: string) => {
    const targetLang = lang === 'en' ? 'fr' : 'en';
    const prompt =
      targetLang === 'en'
        ? `Translate the following explanation clearly into English:\n\n${text}`
        : `Traduis clairement l'explication suivante en français :\n\n${text}`;
    void sendPrompt(prompt, targetLang);
  };

  const handleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop?.();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        t('Dictée vocale non prise en charge sur ce navigateur.', 'Voice input is not supported on this browser.')
      );
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognitionRef.current = recognition;
      recognition.lang = lang === 'en' ? 'en-US' : 'fr-FR';
      recognition.interimResults = false;
      recognition.onstart = () => setListening(true);
      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognition.onerror = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setError(
        t('Impossible de démarrer la dictée vocale.', 'Unable to start voice input.')
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('Tuteur intelligent bilingue', 'Bilingual smart tutor')} ·{' '}
            {isTeacher ? t('Mode professeur', 'Teacher mode') : t('Mode élève', 'Student mode')}
            {concoursContext ? ` · ${concoursContext}` : ''}
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 dark:text-white tracking-tight mt-1 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#0D1B32] dark:bg-[#E5A93C] text-[#E5A93C] dark:text-[#0D1B32] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            <span data-no-translate="true">Assistant IA Vokam</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {courses.length > 0 && (
            <select
              aria-label={t('Choisir le cours', 'Choose course context')}
              value={activeCourse?.id || ''}
              onChange={(e) => onSelectCourse(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subject} · {c.title}
                </option>
              ))}
            </select>
          )}
          {messages.length > 0 && (
            <>
              <ExportMenuButton
                label={t('Exporter', 'Export')}
                size="md"
                options={[
                  {
                    label: t('Conversation (PDF)', 'Conversation (PDF)'),
                    hint: t('Questions et réponses', 'Questions & answers'),
                    format: 'pdf' as const,
                    onSelect: () => exportAiPdf(messages, activeCourse, false),
                  },
                  {
                    label: t('Conversation (Markdown)', 'Conversation (Markdown)'),
                    hint: t('Fichier .md structuré', 'Structured .md file'),
                    format: 'md' as const,
                    onSelect: () => exportAiMarkdown(messages, activeCourse, false),
                  },
                ]}
              />
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                  try {
                    localStorage.removeItem(getStorageKey(userId));
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('Effacer', 'Clear')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mandatory disclaimer */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
        <span>
          {t(
            "L'assistant peut se tromper, vérifie avec ton professeur.",
            'The assistant can make mistakes, check with your teacher.'
          )}
        </span>
        <span className="text-[11px] opacity-85">
          {t(
            'Historique conservé localement sur cet appareil.',
            'History stored locally on this device.'
          )}
        </span>
      </div>

      {/* Chat workspace */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col min-h-[460px] overflow-hidden">
        <div className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto max-h-[58vh]">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-6">
              <div className="space-y-2 max-w-[46ch]">
                <div className="w-12 h-12 rounded-2xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-white">
                  {isTeacher
                    ? t('Que souhaitez-vous préparer ?', 'What would you like to prepare?')
                    : t('Pose ta question à Assistant IA Vokam', 'Ask Vokam AI Assistant')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {t(
                    'Écris ou parle : je t’explique étape par étape sans donner directement la réponse de ton devoir.',
                    'Type or speak: I guide you step by step without spoiling your homework answer.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
                {suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="text-left px-4 py-3.5 rounded-xl border border-[#E4E0D5] dark:border-[#243049] bg-[#FAF9F5] dark:bg-[#111827] hover:border-[#163E8A] dark:hover:border-[#E5A93C] text-xs sm:text-sm font-medium text-[#0D1B32] dark:text-[#F5F3EC] transition-colors min-h-[52px]"
                  >
                    {prompt}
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
                  className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-1.5 ${
                    msg.role === 'user'
                      ? 'bg-[#0D1B32] dark:bg-[#E5A93C] text-[#FAF9F5] dark:text-[#0D1B32]'
                      : 'bg-[#F2EFE7] dark:bg-[#111827] text-[#0D1B32] dark:text-[#F5F3EC] border border-[#E4E0D5] dark:border-[#243049]'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span data-no-translate="true">Assistant IA Vokam</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleReadAloud(msg.text)}
                          title={t('Écouter à voix haute', 'Read aloud')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>{t('Lire', 'Read')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTranslateReply(msg.text)}
                          title={t('Traduire la réponse', 'Translate reply')}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <Languages className="w-3 h-3" />
                          <span>{lang === 'en' ? 'FR' : 'EN'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportAiPdf([msg], activeCourse, true)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <FileText className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportAiMarkdown([msg], activeCourse, true)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <FileCode className="w-3 h-3" />
                          <span>MD</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {msg.role === 'assistant' ? (
                    <div className="space-y-2.5">
                      <div className="space-y-1">{renderFormattedText(msg.text)}</div>
                      {Array.isArray(msg.sources) && msg.sources.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Globe className="w-3 h-3 text-emerald-600" />
                            <span>{t('Sources Internet', 'Web sources')}</span>
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((src) => (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-blue-700 dark:text-blue-300 max-w-[220px]"
                              >
                                <span className="truncate">{src.title}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-line">{msg.text}</p>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="w-64 px-4 py-3 rounded-2xl bg-[#F2EFE7] dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] space-y-2">
                <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-violet-600 animate-pulse" />
                  <span>{t('Assistant IA Vokam réfléchit…', 'Vokam AI Assistant is thinking…')}</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse w-11/12" />
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse w-3/4" />
              </div>
            </div>
          )}

          {error && (
            <div className="px-4 py-3 text-xs sm:text-sm text-red-900 dark:text-red-200 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/60 rounded-xl">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setUseWebSearch((v) => !v)}
              aria-pressed={useWebSearch}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                useWebSearch
                  ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{useWebSearch ? t('Recherche Web active', 'Web search on') : t('Recherche Web coupée', 'Web search off')}</span>
            </button>
            <button
              type="button"
              onClick={handleVoiceInput}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                listening
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{listening ? t('Écoute…', 'Listening…') : t('Voix', 'Voice')}</span>
            </button>
          </div>
          <div className="flex items-end gap-2.5">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt(input);
                }
              }}
              placeholder={t(
                'Pose ta question à Assistant IA Vokam…',
                'Ask Vokam AI Assistant a question…'
              )}
              className="flex-1 min-h-[46px] max-h-32 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={t('Envoyer', 'Send')}
              className="min-h-[46px] min-w-[46px] sm:px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-sm font-semibold disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{t('Envoyer', 'Send')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
