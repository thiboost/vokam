import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Course, UserRole } from '../types';

export interface WebSource {
  url: string;
  title: string;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  courses: Course[];
  effectiveRole: UserRole;
  isAuthenticated: boolean;
  onOpenCourse?: (courseId: string) => void;
  onOpenAiChat?: () => void;
}

const QUICK_SEARCHES = [
  'Apprendre l’IA générative en 2027',
  'Bases de Python et TypeScript',
  'Montage vidéo DaVinci Resolve pour débutant',
  'Cybersécurité défensive et bonnes pratiques',
];

function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getHostname(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return raw;
  }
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
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderAnswer(text: string): React.ReactNode {
  return text.split('\n').map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;
    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      return (
        <h4
          key={i}
          className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 mt-2.5"
        >
          {renderInline(trimmed.replace(/^#{2,3}\s+/, ''))}
        </h4>
      );
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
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

export function GlobalSearchModal({
  open,
  onClose,
  courses,
  effectiveRole,
  isAuthenticated,
  onOpenCourse,
  onOpenAiChat,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [sources, setSources] = useState<WebSource[]>([]);
  const [lastSearchedQuery, setLastSearchedQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const matchingCourses = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return courses.slice(0, 4);
    return courses
      .filter((c) => {
        const hay = `${c.title} ${c.subject} ${c.level} ${c.roomCode}`.toLowerCase();
        return hay.includes(clean);
      })
      .slice(0, 5);
  }, [courses, query]);

  const runWebAiSearch = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || loading) return;
    setQuery(clean);
    setLoading(true);
    setError(null);
    setAnswer(null);
    setSources([]);
    setLastSearchedQuery(clean);

    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          role: effectiveRole,
          courseTitles: courses.map((c) => `${c.title} (${c.subject})`).slice(0, 12),
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: WebSource[];
        error?: string;
      };
      if (!res.ok || !data.answer) {
        setError(data.error || 'Aucun résultat trouvé. Essayez une autre formulation.');
        return;
      }
      setAnswer(data.answer);
      const validSources = Array.isArray(data.sources)
        ? data.sources.filter((s) => s && typeof s.url === 'string' && isSafeExternalUrl(s.url))
        : [];
      setSources(validSources);
    } catch {
      setError('Connexion au serveur impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runWebAiSearch(query);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 pt-12 sm:pt-16 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche globale Internet et Assistant IA Vokam"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-modal-pop">
        {/* Search input header */}
        <form
          onSubmit={handleSubmit}
          className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
        >
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Search className="w-4 h-4" />
          </div>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un cours, un concept ou une info sur le Web & l’IA…"
            className="flex-1 min-w-0 bg-transparent border-0 focus:ring-0 focus-visible:ring-0 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={!query.trim() || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Globe className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Rechercher</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la recherche"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        {/* Results body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Quick suggestions when empty */}
          {!answer && !loading && !error && !query.trim() && (
            <div className="space-y-2.5 animate-fade-in-up">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recherches populaires (Internet + IA)
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_SEARCHES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => void runWebAiSearch(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Instant Vokam Course matches */}
          {matchingCourses.length > 0 && (
            <section className="space-y-2.5 animate-fade-in-up">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  Cours sur Vokam ({matchingCourses.length})
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingCourses.map((course) => (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => {
                      onOpenCourse?.(course.id);
                      onClose();
                    }}
                    className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-blue-500 savoir-card-hover flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {course.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {course.subject} · {course.level}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Web + AI Search action banner when user typed but hasn't queried yet */}
          {query.trim() && !loading && !answer && !error && lastSearchedQuery !== query.trim() && (
            <button
              type="button"
              onClick={() => void runWebAiSearch(query)}
              className="w-full p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/35 hover:bg-blue-50 dark:hover:bg-blue-950/55 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-900 dark:text-blue-200 truncate">
                    Rechercher « {query.trim()} » sur Internet &amp; Assistant IA Vokam
                  </p>
                  <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                    Sources web actualisées + explication pédagogique synthétisée
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-blue-700 dark:text-blue-300 shrink-0" />
            </button>
          )}

          {/* Loading shimmer state */}
          {loading && (
            <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 animate-fade-in">
              <div className="flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-300">
                <Globe className="w-4 h-4 animate-spin" />
                <span>Recherche en direct sur Internet et synthèse Assistant IA Vokam…</span>
              </div>
              <div className="h-3.5 rounded-lg animate-shimmer w-11/12" />
              <div className="h-3.5 rounded-lg animate-shimmer w-full" />
              <div className="h-3.5 rounded-lg animate-shimmer w-4/5" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <div className="h-11 rounded-xl animate-shimmer" />
                <div className="h-11 rounded-xl animate-shimmer" />
              </div>
            </div>
          )}

          {/* Error state */}
          {error && !loading && (
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-300 animate-fade-in">
              {error}
            </div>
          )}

          {/* Grounded AI + Web answer */}
          {answer && !loading && (
            <div className="space-y-4 animate-fade-in-up">
              <div className="rounded-2xl border border-blue-100 dark:border-blue-900/50 bg-blue-50/40 dark:bg-slate-800/50 p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-blue-100 dark:border-slate-700/70">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    Synthèse Web &amp; Assistant IA Vokam
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <Globe className="w-3 h-3" />
                    Internet en direct
                  </span>
                </div>
                <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed space-y-1.5">
                  {renderAnswer(answer)}
                </div>
              </div>

              {sources.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" />
                    Sources Internet vérifiées ({sources.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 savoir-card-hover flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                            {src.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {getHostname(src.url)}
                          </p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {isAuthenticated && onOpenAiChat && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAiChat();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Approfondir dans Assistant IA Vokam
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
