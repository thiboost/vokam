import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Clock,
  Flame,
  Pause,
  Play,
  Plus,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  BADGE_DEFS,
  fetchCourseLeaderboard,
  getDaysSinceIso,
  recordStudyActivity,
} from '../lib/gamificationService';
import {
  createNotification,
  fetchCourseEnrollments,
  fetchCourseGradebook,
} from '../lib/extendedService';
import { fetchCourseLevelTests } from '../lib/levelTestService';
import { getReadableError } from '../lib/validation';
import type {
  Course,
  Enrollment,
  GamificationEntry,
  LevelTestResult,
  UserRole,
} from '../types';

interface GamificationViewProps {
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (courseId: string) => void;
}

interface DomainStat {
  subject: string;
  coursesCount: number;
  avgRatePct: number;
  samples: number;
}

interface DropoutAlert {
  studentId: string;
  studentName: string;
  reason: string;
  severity: 'high' | 'medium';
  daysInactive: number;
}

export function GamificationView({
  userId,
  userName,
  effectiveRole,
  isAdmin,
  courses,
  activeCourse,
  onSelectCourse,
}: GamificationViewProps) {
  const isStaff = effectiveRole === 'teacher';

  const [leaderboard, setLeaderboard] = useState<GamificationEntry[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [levelTests, setLevelTests] = useState<LevelTestResult[]>([]);
  const [domainStats, setDomainStats] = useState<DomainStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sendingAlertId, setSendingAlertId] = useState<string | null>(null);

  // Study timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [weeklyGoalInput, setWeeklyGoalInput] = useState('180');

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const loadCourseProgress = useCallback(async () => {
    if (!activeCourse) {
      setLeaderboard([]);
      setEnrollments([]);
      setLevelTests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const isTeacherOfCourse = activeCourse.teacherId === userId;
      const [lb, enr, tests] = await Promise.all([
        fetchCourseLeaderboard(activeCourse.id).catch(() => []),
        isStaff
          ? fetchCourseEnrollments(activeCourse.id, userId, isAdmin).catch(() => [])
          : Promise.resolve([]),
        fetchCourseLevelTests(activeCourse.id, userId, isTeacherOfCourse, isAdmin).catch(() => []),
      ]);
      setLeaderboard(lb);
      setEnrollments(enr);
      setLevelTests(tests);

      const mine = lb.find((e) => e.studentId === userId);
      if (mine) {
        setWeeklyGoalInput(String(mine.weeklyGoalMinutes || 180));
      }
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [activeCourse, isAdmin, isStaff, userId]);

  useEffect(() => {
    void loadCourseProgress();
  }, [loadCourseProgress]);

  // Aggregate success rates per domain across accessible courses
  useEffect(() => {
    if (courses.length === 0) {
      setDomainStats([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const map = new Map<string, { coursesCount: number; sumPct: number; samples: number }>();
      for (const c of courses.slice(0, 8)) {
        const entry = map.get(c.subject) || { coursesCount: 0, sumPct: 0, samples: 0 };
        entry.coursesCount += 1;
        const isTeacherOfCourse = c.teacherId === userId;
        try {
          const [tests, gb] = await Promise.all([
            fetchCourseLevelTests(c.id, userId, isTeacherOfCourse, isAdmin).catch(() => []),
            fetchCourseGradebook(c.id, userId, isTeacherOfCourse, isAdmin).catch(() => ({
              assignments: [],
              submissionsByAssignment: {},
            })),
          ]);
          for (const t of tests) {
            if (t.total > 0) {
              entry.sumPct += Math.round((t.score / t.total) * 100);
              entry.samples += 1;
            }
          }
          for (const list of Object.values(gb.submissionsByAssignment)) {
            for (const sub of list) {
              if (sub.isGraded && sub.maxScore > 0) {
                entry.sumPct += Math.round((sub.score / sub.maxScore) * 100);
                entry.samples += 1;
              }
            }
          }
        } catch {
          // ignore per-course read errors
        }
        map.set(c.subject, entry);
      }

      if (cancelled) return;
      const stats: DomainStat[] = Array.from(map.entries()).map(([subject, val]) => ({
        subject,
        coursesCount: val.coursesCount,
        avgRatePct: val.samples > 0 ? Math.round(val.sumPct / val.samples) : 0,
        samples: val.samples,
      }));
      setDomainStats(stats.sort((a, b) => b.avgRatePct - a.avgRatePct));
    })();
    return () => {
      cancelled = true;
    };
  }, [courses, isAdmin, userId]);

  const handleSaveStudySession = async (minutesToAdd: number, xpToAdd: number) => {
    if (!activeCourse) return;
    setError(null);
    setNotice(null);
    const updated = await recordStudyActivity({
      course: activeCourse,
      studentId: userId,
      studentName: userName,
      xpDelta: xpToAdd,
      minutesDelta: minutesToAdd,
      weeklyGoalMinutes: Number(weeklyGoalInput) || 180,
    });
    if (updated) {
      setTimerRunning(false);
      setElapsedSeconds(0);
      setNotice(`Bravo ! +${minutesToAdd} min d’étude et +${xpToAdd} XP enregistrés.`);
      await loadCourseProgress();
    } else {
      setError('Impossible d’enregistrer la session. Réessayez.');
    }
  };

  const handleUpdateWeeklyGoal = async () => {
    if (!activeCourse) return;
    const goal = Math.min(2400, Math.max(30, Number(weeklyGoalInput) || 180));
    setWeeklyGoalInput(String(goal));
    const updated = await recordStudyActivity({
      course: activeCourse,
      studentId: userId,
      studentName: userName,
      xpDelta: 0,
      minutesDelta: 0,
      weeklyGoalMinutes: goal,
    });
    if (updated) {
      setNotice(`Objectif hebdomadaire mis à jour : ${goal} minutes / semaine.`);
      await loadCourseProgress();
    }
  };

  const handleSendDropoutAlert = async (alert: DropoutAlert) => {
    if (!activeCourse) return;
    setSendingAlertId(alert.studentId);
    setError(null);
    try {
      await createNotification({
        recipientId: alert.studentId,
        courseId: activeCourse.id,
        actorId: userId,
        actorName: userName,
        kind: 'announcement',
        title: `Suivi pédagogique · ${activeCourse.title}`,
        body: `Bonjour ${alert.studentName}, nous avons remarqué un ralentissement (${alert.reason}). Revenez continuer votre progression quand vous voulez !`,
      });
      setNotice(`Un message d’encouragement a été envoyé à ${alert.studentName}.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSendingAlertId(null);
    }
  };

  const myEntry = leaderboard.find((e) => e.studentId === userId) || null;
  const myXp = myEntry?.xp || 0;
  const myLevel = myEntry?.level || 1;
  const levelProgressPct = Math.min(100, Math.round(((myXp % 150) / 150) * 100));
  const myStreak = myEntry?.streakDays || 0;
  const myWeeklyMinutes = myEntry?.weeklyMinutes || 0;
  const myWeeklyGoal = myEntry?.weeklyGoalMinutes || 180;
  const weeklyPct = Math.min(100, Math.round((myWeeklyMinutes / myWeeklyGoal) * 100));
  const myBadges = new Set<string>(myEntry?.badges || []);

  // Build teacher dropout risk list
  const dropoutAlerts: DropoutAlert[] = isStaff
    ? (() => {
        const list: DropoutAlert[] = [];
        const lbById = new Map(leaderboard.map((e) => [e.studentId, e]));
        const testById = new Map(levelTests.map((t) => [t.studentId, t]));
        const seen = new Set<string>();

        for (const enr of enrollments) {
          seen.add(enr.studentId);
          const lb = lbById.get(enr.studentId);
          const test = testById.get(enr.studentId);
          const daysInactive = lb?.lastActiveDate ? getDaysSinceIso(lb.lastActiveDate) : 99;
          const completedCount = enr.completedLessonIds?.length || 0;
          const lowTest = test && test.total > 0 && test.score / test.total < 0.4;

          if (daysInactive >= 4 || (completedCount === 0 && !lb) || lowTest) {
            const reasons: string[] = [];
            if (daysInactive >= 4 && daysInactive < 90) reasons.push(`Inactif depuis ${daysInactive} j`);
            else if (!lb) reasons.push('Aucune activité enregistrée');
            if (completedCount === 0) reasons.push('0 chapitre terminé');
            if (lowTest) reasons.push(`Test de niveau faible (${test.score}/${test.total})`);

            list.push({
              studentId: enr.studentId,
              studentName: enr.studentName,
              reason: reasons.join(' · '),
              severity: daysInactive >= 7 || lowTest ? 'high' : 'medium',
              daysInactive,
            });
          }
        }

        for (const lb of leaderboard) {
          if (seen.has(lb.studentId) || lb.studentId === activeCourse?.teacherId) continue;
          const daysInactive = getDaysSinceIso(lb.lastActiveDate);
          if (daysInactive >= 4) {
            list.push({
              studentId: lb.studentId,
              studentName: lb.studentName,
              reason: `Inactif depuis ${daysInactive} j`,
              severity: daysInactive >= 7 ? 'high' : 'medium',
              daysInactive,
            });
          }
        }

        return list.sort((a, b) => b.daysInactive - a.daysInactive);
      })()
    : [];

  const timerMinutes = Math.floor(elapsedSeconds / 60);
  const timerSecs = elapsedSeconds % 60;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Points XP · Badges · Séries quotidiennes · Temps d’étude & alertes pédagogiques
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 dark:text-white tracking-tight mt-1 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </span>
            <span>Progression & Gamification</span>
          </h2>
        </div>

        {courses.length > 0 && (
          <select
            aria-label="Choisir une classe"
            value={activeCourse?.id || ''}
            onChange={(e) => onSelectCourse(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject} · {c.title}
              </option>
            ))}
          </select>
        )}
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

      {/* Teacher dropout risk alert banner */}
      {isStaff && dropoutAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/40 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 className="text-sm font-semibold font-display">
              Alertes de décrochage ({dropoutAlerts.length}{' '}
              {dropoutAlerts.length > 1 ? 'étudiants à relancer' : 'étudiant à relancer'})
            </h3>
          </div>
          <div className="space-y-2">
            {dropoutAlerts.map((al) => (
              <div
                key={al.studentId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/60 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{al.studentName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        al.severity === 'high'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {al.severity === 'high' ? 'Prioritaire' : 'À surveiller'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{al.reason}</p>
                </div>
                <button
                  type="button"
                  disabled={sendingAlertId === al.studentId}
                  onClick={() => void handleSendDropoutAlert(al)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{sendingAlertId === al.studentId ? 'Envoi…' : 'Envoyer un rappel'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Niveau & XP</span>
            <Trophy className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          <p className="text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
            Niv. {myLevel} · {myXp} XP
          </p>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-blue-700 rounded-full" style={{ width: `${levelProgressPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Série quotidienne</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <p className="text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
            {myStreak} {myStreak > 1 ? 'jours' : 'jour'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Continuez chaque jour pour débloquer la Semaine de feu.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Objectif semaine</span>
            <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
            {myWeeklyMinutes} / {myWeeklyGoal} min
          </p>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${weeklyPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Badges obtenus</span>
            <Award className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <p className="text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
            {myBadges.size} / {BADGE_DEFS.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Total d’étude : {myEntry?.studyMinutesTotal || 0} min
          </p>
        </div>
      </div>

      {/* Study Timer + Weekly Goal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Chronomètre de révision</span>
            </h3>
            <span className="font-mono text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums">
              {String(timerMinutes).padStart(2, '0')}:{String(timerSecs).padStart(2, '0')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!activeCourse}
              onClick={() => setTimerRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{timerRunning ? 'Pause' : 'Démarrer'}</span>
            </button>
            <button
              type="button"
              disabled={!activeCourse || elapsedSeconds < 60}
              onClick={() =>
                void handleSaveStudySession(
                  Math.max(1, Math.round(elapsedSeconds / 60)),
                  Math.max(10, Math.round(elapsedSeconds / 60) * 5)
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-45"
            >
              Valider le chrono
            </button>
            <button
              type="button"
              disabled={!activeCourse}
              onClick={() => void handleSaveStudySession(15, 25)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+15 min (+25 XP)</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-600 dark:text-slate-400">
              Objectif hebdomadaire (min) :
            </label>
            <input
              type="number"
              min={30}
              max={2400}
              value={weeklyGoalInput}
              onChange={(e) => setWeeklyGoalInput(e.target.value)}
              className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 font-mono"
            />
            <button
              type="button"
              disabled={!activeCourse}
              onClick={() => void handleUpdateWeeklyGoal()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </div>

        {/* Success rate by domain */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Taux de réussite par domaine</span>
          </h3>
          {domainStats.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complétez des tests de niveau ou devoirs corrigés pour voir vos statistiques par domaine.
            </p>
          ) : (
            <div className="space-y-3">
              {domainStats.map((d) => (
                <div key={d.subject} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {d.subject} ({d.coursesCount})
                    </span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {d.samples > 0 ? `${d.avgRatePct}%` : 'En attente'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all"
                      style={{ width: `${d.samples > 0 ? d.avgRatePct : 4}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Badges */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
          Badges de réussite
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BADGE_DEFS.map((b) => {
            const unlocked = myBadges.has(b.id);
            return (
              <div
                key={b.id}
                className={`rounded-xl border p-3.5 space-y-1 transition-opacity ${
                  unlocked
                    ? b.colorClass
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 opacity-65'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Award className="w-4 h-4 shrink-0" />
                  <span className="truncate">{b.label}</span>
                </div>
                <p className="text-[11px] leading-snug">{b.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Class Leaderboard */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
            Classement de la classe {activeCourse ? `· ${activeCourse.title}` : ''}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {leaderboard.length} participant{leaderboard.length > 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-slate-500">Chargement du classement…</p>
        ) : leaderboard.length === 0 ? (
          <p className="p-5 text-sm text-slate-500 dark:text-slate-400">
            Soyez le premier à enregistrer une session d’étude ou de flashcards pour apparaître sur le podium !
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaderboard.map((entry, idx) => {
              const isMe = entry.studentId === userId;
              return (
                <div
                  key={entry.id}
                  className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                    isMe ? 'bg-blue-50/70 dark:bg-blue-950/35' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-amber-950'
                          : idx === 1
                            ? 'bg-slate-300 text-slate-800'
                            : idx === 2
                              ? 'bg-orange-300 text-orange-950'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {entry.studentName}
                        {isMe && (
                          <span className="ml-2 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                            (Vous)
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Niv. {entry.level} · Série {entry.streakDays} j · {entry.badges.length} badge
                        {entry.badges.length > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                    {entry.xp} XP
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
