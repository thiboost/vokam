import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Download, Printer, Table2 } from 'lucide-react';
import { fetchCourseGradebook } from '../lib/extendedService';
import {
  fetchCourseLevelTests,
  getLevelBadgeClasses,
  getLevelBadgeLabel,
} from '../lib/levelTestService';
import { getReadableError } from '../lib/validation';
import type { Assignment, Course, LevelTestResult, Submission, UserRole } from '../types';

interface GradebookViewProps {
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (id: string) => void;
  userId: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
}

export function GradebookView({
  courses,
  activeCourse,
  onSelectCourse,
  userId,
  effectiveRole,
  isAdmin,
}: GradebookViewProps) {
  const isTeacher = effectiveRole === 'teacher';
  const isOwner = Boolean(activeCourse && (activeCourse.teacherId === userId || isAdmin));

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [subsMap, setSubsMap] = useState<Record<string, Submission[]>>({});
  const [levelTests, setLevelTests] = useState<LevelTestResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeCourse) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchCourseGradebook(activeCourse.id, userId, isTeacher && isOwner, isAdmin),
      fetchCourseLevelTests(activeCourse.id, userId, isTeacher && isOwner, isAdmin),
    ])
      .then(([res, tests]) => {
        if (cancelled) return;
        setAssignments(res.assignments);
        setSubsMap(res.submissionsByAssignment);
        setLevelTests(tests);
      })
      .catch((err) => {
        if (!cancelled) setError(getReadableError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCourse?.id, userId, isTeacher, isOwner, isAdmin]);

  // Build rows: one per student
  const rows = useMemo(() => {
    const studentMap = new Map<
      string,
      { studentId: string; studentName: string; scores: Record<string, Submission> }
    >();
    for (const asg of assignments) {
      for (const sub of subsMap[asg.id] || []) {
        let entry = studentMap.get(sub.studentId);
        if (!entry) {
          entry = { studentId: sub.studentId, studentName: sub.studentName, scores: {} };
          studentMap.set(sub.studentId, entry);
        }
        entry.scores[asg.id] = sub;
      }
    }

    return Array.from(studentMap.values()).map((row) => {
      const gradedSubs = Object.values(row.scores).filter((s) => s.status === 'graded');
      const avgOutOf20 =
        gradedSubs.length > 0
          ? gradedSubs.reduce((sum, s) => sum + (s.score / Math.max(1, s.maxScore)) * 20, 0) /
            gradedSubs.length
          : null;
      return { ...row, gradedCount: gradedSubs.length, avgOutOf20 };
    });
  }, [assignments, subsMap]);

  const classAvg = useMemo(() => {
    const valid = rows.filter((r) => r.avgOutOf20 !== null);
    if (valid.length === 0) return null;
    return valid.reduce((sum, r) => sum + (r.avgOutOf20 || 0), 0) / valid.length;
  }, [rows]);

  const exportCsv = () => {
    if (!activeCourse) return;
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const headers = ['Étudiant', ...assignments.map((a) => `${a.title} (/${a.maxScore})`), 'Moyenne /20'];
    const lines = [headers.map(escapeCsv).join(';')];

    for (const r of rows) {
      const cells = [
        r.studentName,
        ...assignments.map((a) => {
          const s = r.scores[a.id];
          if (!s) return 'Non rendu';
          if (s.status === 'graded') return String(s.score).replace('.', ',');
          return s.status === 'revision_requested' ? 'À revoir' : 'En attente';
        }),
        r.avgOutOf20 !== null ? r.avgOutOf20.toFixed(1).replace('.', ',') : '—',
      ];
      lines.push(cells.map(escapeCsv).join(';'));
    }

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `notes-${activeCourse.roomCode.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 print:border-0">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Synthèse des notes · Export CSV & PDF
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 tracking-tight mt-1">
            Carnet de notes
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          {courses.length > 0 && (
            <select
              aria-label="Sélectionner un cours"
              value={activeCourse?.id || ''}
              onChange={(e) => onSelectCourse(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subject} · {c.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Imprimer / PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-red-900 bg-red-50 border border-red-200 rounded-xl">
          {error}
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Devoirs publiés</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {assignments.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500">{isTeacher ? 'Étudiants évalués' : 'Copies rendues'}</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {isTeacher
              ? rows.length
              : assignments.filter((a) => (subsMap[a.id] || []).length > 0).length}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500">
            {isTeacher ? 'Moyenne de classe' : 'Votre moyenne'}
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-blue-800 mt-1">
            {classAvg !== null ? `${classAvg.toFixed(1)} / 20` : '—'}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <p className="p-8 text-sm text-slate-500 text-center">Calcul du carnet de notes…</p>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Table2 className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">Aucune note enregistrée</p>
            <p className="text-xs text-slate-500">
              Les moyennes apparaîtront automatiquement dès que des exercices auront été envoyés et corrigés.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-semibold whitespace-nowrap">Étudiant</th>
                  {assignments.map((a) => (
                    <th key={a.id} className="px-4 py-3.5 font-semibold whitespace-nowrap">
                      {a.title}
                      <span className="block font-mono font-normal text-slate-400">/{a.maxScore}</span>
                    </th>
                  ))}
                  <th className="px-5 py-3.5 font-semibold text-right whitespace-nowrap">
                    Moyenne /20
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.studentId} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                      {r.studentName}
                    </td>
                    {assignments.map((a) => {
                      const s = r.scores[a.id];
                      return (
                        <td
                          key={a.id}
                          className="px-4 py-3.5 font-mono tabular-nums text-xs whitespace-nowrap"
                        >
                          {!s ? (
                            <span className="text-slate-400">—</span>
                          ) : s.status === 'graded' ? (
                            <span className="text-emerald-800 font-semibold">
                              {s.score}/{s.maxScore}
                            </span>
                          ) : s.status === 'revision_requested' ? (
                            <span className="text-amber-700 font-sans">À revoir</span>
                          ) : (
                            <span className="text-slate-600 font-sans">En attente</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {r.avgOutOf20 !== null ? r.avgOutOf20.toFixed(1) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Diagnostic Level Test Performances */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold font-display text-slate-900 dark:text-slate-100">
                Performances &amp; tests de niveau
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isTeacher
                  ? 'Résultats du diagnostic initial des étudiants inscrits à cette classe.'
                  : 'Votre évaluation diagnostique pour cette classe.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {levelTests.length} résultat{levelTests.length > 1 ? 's' : ''}
          </span>
        </div>

        {levelTests.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            Aucun test de niveau enregistré pour cette classe pour le moment.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {levelTests.map((t) => (
              <div
                key={`${t.courseId}-${t.studentId}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {t.studentName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeCourse?.subject || 'Classe'} · Score {t.score}/{t.total}
                  </p>
                </div>
                <span
                  className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${getLevelBadgeClasses(
                    t.levelBadge
                  )}`}
                >
                  {getLevelBadgeLabel(t.levelBadge)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
