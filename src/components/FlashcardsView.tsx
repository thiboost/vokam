import React, { useCallback, useEffect, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Layers,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { fetchLessons } from '../lib/classroomService';
import {
  applySpacedRepetition,
  createFlashcardDeck,
  deleteFlashcardDeck,
  fetchMyFlashcardDecks,
  getDueCards,
  updateFlashcardDeckCards,
  type ReviewRating,
} from '../lib/flashcardsService';
import { recordStudyActivity } from '../lib/gamificationService';
import { getReadableError } from '../lib/validation';
import type { Course, FlashcardDeck, FlashcardItem, Lesson } from '../types';

interface FlashcardsViewProps {
  userId: string;
  userName: string;
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (courseId: string) => void;
  initialLessonId?: string | null;
  onClearInitialLesson?: () => void;
}

export function FlashcardsView({
  userId,
  userName,
  courses,
  activeCourse,
  onSelectCourse,
  initialLessonId,
  onClearInitialLesson,
}: FlashcardsViewProps) {
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [cardCount, setCardCount] = useState<number>(6);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Study session state
  const [activeDeck, setActiveDeck] = useState<FlashcardDeck | null>(null);
  const [reviewQueue, setReviewQueue] = useState<FlashcardItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);

  // Manual card add form
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [showManual, setShowManual] = useState(false);

  const loadDecks = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMyFlashcardDecks(userId);
      setDecks(list);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadDecks();
  }, [loadDecks]);

  useEffect(() => {
    if (!activeCourse) {
      setLessons([]);
      setSelectedLessonId('');
      return;
    }
    let cancelled = false;
    fetchLessons(activeCourse.id, activeCourse.teacherId === userId, userId)
      .then((list) => {
        if (cancelled) return;
        setLessons(list);
        if (initialLessonId && list.some((l) => l.id === initialLessonId)) {
          setSelectedLessonId(initialLessonId);
          onClearInitialLesson?.();
        } else {
          setSelectedLessonId((prev) => (prev && list.some((l) => l.id === prev) ? prev : list[0]?.id || ''));
        }
      })
      .catch(() => {
        if (!cancelled) setLessons([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCourse, initialLessonId, onClearInitialLesson, userId]);

  const handleGenerateWithAI = async () => {
    if (!activeCourse) {
      setError('Sélectionnez d’abord un cours.');
      return;
    }
    const lesson = lessons.find((l) => l.id === selectedLessonId) || null;
    setGenerating(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/ai/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: activeCourse.title,
          courseSubject: activeCourse.subject,
          lessonTitle: lesson?.title || activeCourse.title,
          lessonObjective: lesson?.objective || activeCourse.summary,
          lessonContent: lesson?.content || activeCourse.summary,
          count: cardCount,
        }),
      });
      const data = (await res.json()) as { cards?: FlashcardItem[]; error?: string };
      if (!res.ok || !data.cards || data.cards.length === 0) {
        setError(data.error || 'Assistant IA Vokam n’a pas pu générer les flashcards. Réessayez.');
        return;
      }

      const created = await createFlashcardDeck({
        ownerId: userId,
        courseId: activeCourse.id,
        courseTitle: activeCourse.title,
        lessonId: lesson?.id || '',
        lessonTitle: lesson?.title || activeCourse.title,
        cards: data.cards,
      });

      setDecks((prev) => [created, ...prev]);
      setNotice(`${created.cards.length} flashcards générées par Assistant IA Vokam et enregistrées !`);
      startStudySession(created, true);
    } catch {
      setError('Connexion au serveur impossible pour générer les flashcards.');
    } finally {
      setGenerating(false);
    }
  };

  const startStudySession = (deck: FlashcardDeck, allCards = false) => {
    const due = getDueCards(deck);
    const queue = allCards || due.length === 0 ? [...deck.cards] : due;
    setActiveDeck(deck);
    setReviewQueue(queue);
    setCurrentIdx(0);
    setFlipped(false);
    setSessionDone(false);
  };

  const handleRateCard = async (rating: ReviewRating) => {
    if (!activeDeck) return;
    const currentCard = reviewQueue[currentIdx];
    if (!currentCard) return;

    const updatedCard = applySpacedRepetition(currentCard, rating);
    const nextDeckCards = activeDeck.cards.map((c) => (c.id === updatedCard.id ? updatedCard : c));
    const nextDeck: FlashcardDeck = { ...activeDeck, cards: nextDeckCards };

    setActiveDeck(nextDeck);
    setDecks((prev) => prev.map((d) => (d.id === nextDeck.id ? nextDeck : d)));

    try {
      await updateFlashcardDeckCards(userId, activeDeck.id, nextDeckCards);
    } catch {
      // keep optimistic UI state
    }

    if (currentIdx + 1 >= reviewQueue.length) {
      setSessionDone(true);
      setFlipped(false);
      const targetCourse = courses.find((c) => c.id === activeDeck.courseId) || activeCourse;
      if (targetCourse) {
        try {
          await recordStudyActivity({
            course: targetCourse,
            studentId: userId,
            studentName: userName,
            xpDelta: 35,
            minutesDelta: 5,
            unlockBadge: 'flashcard_master',
          });
        } catch {
          // keep completion UI even if activity sync fails
        }
      }
      setNotice('Session terminée ! +35 XP et badge « Maître Flashcards » débloqué.');
    } else {
      setCurrentIdx((i) => i + 1);
      setFlipped(false);
    }
  };

  const handleAddManualCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFront.trim() || !manualBack.trim()) return;
    const targetDeck = activeDeck;
    const newCard: FlashcardItem = {
      id: `fc-m-${Date.now()}`,
      front: manualFront.trim().slice(0, 300),
      back: manualBack.trim().slice(0, 600),
      ease: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewAt: Date.now(),
    };

    try {
      if (targetDeck) {
        const nextCards = [...targetDeck.cards, newCard].slice(0, 30);
        await updateFlashcardDeckCards(userId, targetDeck.id, nextCards);
        const updatedDeck = { ...targetDeck, cards: nextCards };
        setActiveDeck(updatedDeck);
        setDecks((prev) => prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d)));
      } else {
        const created = await createFlashcardDeck({
          ownerId: userId,
          courseId: activeCourse?.id || '',
          courseTitle: activeCourse?.title || 'Révision libre',
          lessonId: selectedLessonId || '',
          lessonTitle:
            lessons.find((l) => l.id === selectedLessonId)?.title ||
            activeCourse?.title ||
            'Cartes personnelles',
          cards: [newCard],
        });
        setDecks((prev) => [created, ...prev]);
        setActiveDeck(created);
      }
      setManualFront('');
      setManualBack('');
      setNotice('Carte ajoutée au paquet.');
    } catch (err) {
      setError(getReadableError(err));
    }
  };

  const handleDeleteDeck = async (deckId: string) => {
    try {
      await deleteFlashcardDeck(userId, deckId);
      setDecks((prev) => prev.filter((d) => d.id !== deckId));
      if (activeDeck?.id === deckId) {
        setActiveDeck(null);
        setReviewQueue([]);
      }
    } catch (err) {
      setError(getReadableError(err));
    }
  };

  const totalDue = decks.reduce((sum, d) => sum + getDueCards(d).length, 0);
  const currentCard = reviewQueue[currentIdx];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Révision espacée intelligente · Cartes privées synchronisées · Propulsé par Assistant IA Vokam
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 dark:text-white tracking-tight mt-1 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </span>
            <span>Flashcards IA</span>
          </h2>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <span className="text-slate-500 dark:text-slate-400">À revoir : </span>
            <strong className="text-blue-700 dark:text-blue-400 font-mono">{totalDue}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <span className="text-slate-500 dark:text-slate-400">Paquets : </span>
            <strong className="text-slate-900 dark:text-white font-mono">{decks.length}</strong>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs sm:text-sm text-red-900 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Generator bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Générer depuis une leçon avec Assistant IA Vokam</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Carte manuelle</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <select
            aria-label="Cours"
            value={activeCourse?.id || ''}
            onChange={(e) => onSelectCourse(e.target.value)}
            className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
          >
            {courses.length === 0 && <option value="">Aucun cours disponible</option>}
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject} · {c.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Leçon"
            value={selectedLessonId}
            onChange={(e) => setSelectedLessonId(e.target.value)}
            className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
          >
            {lessons.length === 0 && <option value="">Tout le cours</option>}
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Nombre de cartes"
            value={cardCount}
            onChange={(e) => setCardCount(Number(e.target.value))}
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value={4}>4 cartes</option>
            <option value={6}>6 cartes</option>
            <option value={8}>8 cartes</option>
            <option value={10}>10 cartes</option>
          </select>

          <button
            type="button"
            disabled={generating || !activeCourse}
            onClick={() => void handleGenerateWithAI()}
            className="md:col-span-2 min-h-[42px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Brain className="w-4 h-4" />
            <span>{generating ? 'Génération…' : 'Générer'}</span>
          </button>
        </div>

        {showManual && (
          <form
            onSubmit={handleAddManualCard}
            className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3"
          >
            <input
              type="text"
              required
              value={manualFront}
              onChange={(e) => setManualFront(e.target.value)}
              placeholder="Recto (question ou terme)"
              className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              required
              value={manualBack}
              onChange={(e) => setManualBack(e.target.value)}
              placeholder="Verso (réponse concise)"
              className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="md:col-span-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold px-3 py-2 cursor-pointer"
            >
              Ajouter
            </button>
          </form>
        )}
      </div>

      {/* Study Stage */}
      {activeDeck && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{activeDeck.courseTitle}</p>
              <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-white">
                {activeDeck.lessonTitle}
              </h3>
            </div>
            <div className="flex items-center gap-3 text-xs">
              {!sessionDone && reviewQueue.length > 0 && (
                <span className="font-mono text-slate-600 dark:text-slate-300">
                  Carte {currentIdx + 1} / {reviewQueue.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveDeck(null)}
                className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>

          {sessionDone ? (
            <div className="py-10 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <h4 className="text-lg font-semibold font-display text-slate-900 dark:text-white">
                  Bravo, session terminée !
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  La révision espacée a programmé la prochaine répétition pour chaque carte.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startStudySession(activeDeck, true)}
                className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                Revoir tout le paquet
              </button>
            </div>
          ) : currentCard ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className={`w-full min-h-[220px] rounded-2xl border-2 p-6 sm:p-8 flex flex-col items-center justify-center text-center gap-3 transition-all cursor-pointer ${
                  flipped
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800/70 hover:border-blue-400'
                }`}
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  {flipped ? 'Verso · Réponse' : 'Recto · Question'}
                </span>
                <p className="text-base sm:text-xl font-medium text-slate-900 dark:text-white leading-relaxed max-w-[54ch]">
                  {flipped ? currentCard.back : currentCard.front}
                </p>
                <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-2">
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{flipped ? 'Cliquer pour revoir la question' : 'Cliquer pour retourner la carte'}</span>
                </span>
              </button>

              {flipped && (
                <div className="space-y-2">
                  <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                    Comment avez-vous retenu cette réponse ?
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleRateCard('again')}
                      className="min-h-[44px] rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold cursor-pointer"
                    >
                      À revoir (10 min)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRateCard('hard')}
                      className="min-h-[44px] rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      Difficile (1 j)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRateCard('good')}
                      className="min-h-[44px] rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 text-xs font-semibold cursor-pointer"
                    >
                      Correct (3 j+)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRateCard('easy')}
                      className="min-h-[44px] rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold cursor-pointer"
                    >
                      Facile (4 j+)
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Decks grid */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
          Mes paquets de révision
        </h3>
        {loading ? (
          <p className="text-sm text-slate-500">Chargement de vos paquets…</p>
        ) : decks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucun paquet pour le moment. Sélectionnez une leçon ci-dessus et cliquez sur « Générer ».
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {decks.map((deck) => {
              const dueCount = getDueCards(deck).length;
              return (
                <div
                  key={deck.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                        {deck.courseTitle || 'Révision libre'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Supprimer ${deck.lessonTitle}`}
                        onClick={() => void handleDeleteDeck(deck.id)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {deck.lessonTitle}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {deck.cards.length} cartes ·{' '}
                      <span className={dueCount > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-emerald-600 dark:text-emerald-400'}>
                        {dueCount > 0 ? `${dueCount} à revoir` : 'À jour'}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => startStudySession(deck)}
                    className="w-full min-h-[38px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {dueCount > 0 ? `Réviser (${dueCount})` : 'Revoir tout'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
