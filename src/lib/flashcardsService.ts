import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { FlashcardDeck, FlashcardItem } from '../types';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

/**
 * Simplified SM-2 spaced-repetition scheduler.
 */
export function applySpacedRepetition(card: FlashcardItem, rating: ReviewRating): FlashcardItem {
  const now = Date.now();
  let ease = Number.isFinite(card.ease) ? card.ease : 2.5;
  let intervalDays = Number.isFinite(card.intervalDays) ? card.intervalDays : 0;
  let repetitions = Number.isFinite(card.repetitions) ? card.repetitions : 0;

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 0;
    ease = Math.max(1.3, ease - 0.2);
    return {
      ...card,
      ease: Number(ease.toFixed(2)),
      intervalDays,
      repetitions,
      nextReviewAt: now + 10 * 60 * 1000, // 10 minutes
    };
  }

  if (rating === 'hard') {
    repetitions += 1;
    intervalDays = intervalDays === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(1.3, ease - 0.12);
  } else if (rating === 'good') {
    repetitions += 1;
    intervalDays =
      repetitions === 1 ? 1 : repetitions === 2 ? 3 : Math.max(2, Math.round(intervalDays * ease));
  } else {
    repetitions += 1;
    intervalDays =
      repetitions === 1 ? 4 : Math.max(4, Math.round(intervalDays * ease * 1.3));
    ease = Math.min(3.2, ease + 0.15);
  }

  return {
    ...card,
    ease: Number(ease.toFixed(2)),
    intervalDays,
    repetitions,
    nextReviewAt: now + intervalDays * 24 * 60 * 60 * 1000,
  };
}

export function getDueCards(deck: FlashcardDeck): FlashcardItem[] {
  const now = Date.now();
  return deck.cards.filter((c) => (c.nextReviewAt || 0) <= now);
}

export async function fetchMyFlashcardDecks(userId: string): Promise<FlashcardDeck[]> {
  try {
    const q = query(
      collection(db, 'users', userId, 'flashcards'),
      where('ownerId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FlashcardDeck, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/flashcards`);
  }
}

export async function createFlashcardDeck(input: {
  ownerId: string;
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  cards: FlashcardItem[];
}): Promise<FlashcardDeck> {
  const cleanCards = input.cards.slice(0, 30).map((c, idx) => ({
    id: c.id || `fc-${Date.now()}-${idx}`,
    front: c.front.trim().slice(0, 300),
    back: c.back.trim().slice(0, 600),
    ease: Number.isFinite(c.ease) ? c.ease : 2.5,
    intervalDays: Number.isFinite(c.intervalDays) ? c.intervalDays : 0,
    repetitions: Number.isFinite(c.repetitions) ? c.repetitions : 0,
    nextReviewAt: Number.isFinite(c.nextReviewAt) ? c.nextReviewAt : Date.now(),
  }));

  try {
    const payload = {
      ownerId: input.ownerId,
      courseId: input.courseId.trim().slice(0, 128),
      courseTitle: input.courseTitle.trim().slice(0, 140),
      lessonId: input.lessonId.trim().slice(0, 128),
      lessonTitle: (input.lessonTitle.trim() || 'Paquet de révision').slice(0, 140),
      cards: cleanCards,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, 'users', input.ownerId, 'flashcards'), payload);
    return { id: ref.id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${input.ownerId}/flashcards`);
  }
}

export async function updateFlashcardDeckCards(
  ownerId: string,
  deckId: string,
  cards: FlashcardItem[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', ownerId, 'flashcards', deckId), {
      cards: cards.slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${ownerId}/flashcards/${deckId}`);
  }
}

export async function deleteFlashcardDeck(ownerId: string, deckId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerId, 'flashcards', deckId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${ownerId}/flashcards/${deckId}`);
  }
}
