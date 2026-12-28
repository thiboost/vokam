import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { Course, GamificationEntry } from '../types';

export interface BadgeDef {
  id: string;
  label: string;
  description: string;
  colorClass: string;
}

export const BADGE_DEFS: BadgeDef[] = [
  {
    id: 'first_step',
    label: 'Premier pas',
    description: 'Première activité enregistrée sur Vokam',
    colorClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  {
    id: 'streak_3',
    label: 'Série 3 jours',
    description: '3 jours consécutifs d’apprentissage',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  {
    id: 'streak_7',
    label: 'Semaine de feu',
    description: '7 jours consécutifs sans interruption',
    colorClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800',
  },
  {
    id: 'xp_250',
    label: 'Apprenti engagé',
    description: 'Atteindre 250 XP dans une classe',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    id: 'xp_1000',
    label: 'Champion de classe',
    description: 'Atteindre 1 000 XP cumulés',
    colorClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  },
  {
    id: 'study_120',
    label: 'Studieux',
    description: '2 heures d’étude cumulées',
    colorClass: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
  },
  {
    id: 'flashcard_master',
    label: 'Maître Flashcards',
    description: 'Valider une session de révision IA',
    colorClass: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
  },
  {
    id: 'goal_reached',
    label: 'Objectif atteint',
    description: 'Atteindre son objectif hebdomadaire',
    colorClass: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
];

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.min(200, Math.floor(Math.max(0, xp) / 150) + 1));
}

export function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getDaysSinceIso(isoDate: string): number {
  if (!isoDate) return 999;
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 999;
  const today = new Date(`${getTodayIso()}T00:00:00`);
  return Math.max(0, Math.round((today.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24)));
}

function evaluateBadges(params: {
  existing: string[];
  xp: number;
  streakDays: number;
  studyMinutesTotal: number;
  weeklyMinutes: number;
  weeklyGoalMinutes: number;
  extraBadge?: string;
}): string[] {
  const set = new Set<string>(params.existing);
  set.add('first_step');
  if (params.streakDays >= 3) set.add('streak_3');
  if (params.streakDays >= 7) set.add('streak_7');
  if (params.xp >= 250) set.add('xp_250');
  if (params.xp >= 1000) set.add('xp_1000');
  if (params.studyMinutesTotal >= 120) set.add('study_120');
  if (params.weeklyMinutes >= params.weeklyGoalMinutes) set.add('goal_reached');
  if (params.extraBadge) set.add(params.extraBadge);
  return Array.from(set).slice(0, 20);
}

export async function fetchCourseLeaderboard(courseId: string): Promise<GamificationEntry[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'courses', courseId, 'leaderboard'),
        where('courseId', '==', courseId),
        limit(100)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GamificationEntry, 'id'>) }))
      .sort((a, b) => b.xp - a.xp);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `courses/${courseId}/leaderboard`);
  }
}

export async function fetchMyGamificationEntry(
  courseId: string,
  studentId: string
): Promise<GamificationEntry | null> {
  try {
    const snap = await getDoc(doc(db, 'courses', courseId, 'leaderboard', studentId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<GamificationEntry, 'id'>) };
  } catch {
    return null;
  }
}

export async function recordStudyActivity(input: {
  course: Course;
  studentId: string;
  studentName: string;
  xpDelta?: number;
  minutesDelta?: number;
  weeklyGoalMinutes?: number;
  unlockBadge?: string;
}): Promise<GamificationEntry | null> {
  if (!input.course?.id || !input.studentId) return null;
  const ref = doc(db, 'courses', input.course.id, 'leaderboard', input.studentId);
  try {
    const snap = await getDoc(ref);
    const today = getTodayIso();
    const prev = snap.exists() ? (snap.data() as Omit<GamificationEntry, 'id'>) : null;

    const daysDiff = prev?.lastActiveDate ? getDaysSinceIso(prev.lastActiveDate) : 999;
    let streakDays = prev?.streakDays || 0;
    if (!prev || !prev.lastActiveDate) {
      streakDays = 1;
    } else if (daysDiff === 1) {
      streakDays += 1;
    } else if (daysDiff > 1) {
      streakDays = 1;
    }

    const xp = Math.min(1000000, Math.max(0, (prev?.xp || 0) + Math.round(input.xpDelta || 0)));
    const level = computeLevelFromXp(xp);
    const minutesAdd = Math.max(0, Math.round(input.minutesDelta || 0));
    const studyMinutesTotal = Math.min(500000, (prev?.studyMinutesTotal || 0) + minutesAdd);
    const weeklyGoalMinutes = Math.min(
      2400,
      Math.max(30, Math.round(input.weeklyGoalMinutes || prev?.weeklyGoalMinutes || 180))
    );
    const weeklyMinutes = Math.min(10080, (prev?.weeklyMinutes || 0) + minutesAdd);

    const badges = evaluateBadges({
      existing: prev?.badges || [],
      xp,
      streakDays,
      studyMinutesTotal,
      weeklyMinutes,
      weeklyGoalMinutes,
      extraBadge: input.unlockBadge,
    });

    const nextDoc = {
      courseId: input.course.id,
      studentId: input.studentId,
      studentName: input.studentName.trim().slice(0, 80) || 'Étudiant',
      teacherId: input.course.teacherId,
      xp,
      level,
      streakDays,
      badges,
      lastActiveDate: today,
      studyMinutesTotal,
      weeklyGoalMinutes,
      weeklyMinutes,
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, nextDoc);
    return { id: input.studentId, ...nextDoc };
  } catch (err) {
    console.warn('Could not update gamification progress:', err);
    return null;
  }
}
