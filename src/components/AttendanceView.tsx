import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Plus, Save, UserCheck, XCircle } from 'lucide-react';
import {
  fetchAttendanceSessions,
  fetchCourseEnrollments,
  saveAttendanceSession,
} from '../lib/extendedService';
import { getReadableError } from '../lib/validation';
import type { AttendanceRecord, AttendanceSession, AttendanceStatus, Course } from '../types';

interface AttendanceViewProps {
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (id: string) => void;
  userId: string;
  isAdmin: boolean;
}

const STATUS_META: { value: AttendanceStatus; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { value: 'present', label: 'Présent', Icon: CheckCircle2 },
  { value: 'late', label: 'Retard', Icon: Clock },
  { value: 'absent', label: 'Absent', Icon: XCircle },
];

export function AttendanceView({
  courses,
  activeCourse,
  onSelectCourse,
  userId,
  isAdmin,
}: AttendanceViewProps) {
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [sheetTitle, setSheetTitle] = useState('Appel de la séance');
  const [dateLabel, setDateLabel] = useState(() => new Date().toISOString().slice(0, 10));
  const [newStudentName, setNewStudentName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    if (!activeCourse) return;
    setError(null);
    try {
      const [enr, att] = await Promise.all([
        fetchCourseEnrollments(activeCourse.id, userId, isAdmin),
        fetchAttendanceSessions(activeCourse.id, userId, isAdmin),
      ]);
      setSessions(att);
      if (!editingId) {
        setRecords(
          enr.map((e) => ({
            studentId: e.studentId,
            studentName: e.studentName,
            status: 'present',
          }))
        );
      }
    } catch (err) {
      setError(getReadableError(err));
    }
  };

  useEffect(() => {
    setEditingId(null);
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourse?.id, userId, isAdmin]);

  const handleAddManualStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newStudentName.trim();
    if (!name) return;
    setRecords((prev) => [
      ...prev,
      {
        studentId: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentName: name,
        status: 'present',
      },
    ]);
    setNewStudentName('');
  };

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setRecords((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, status } : r)));
  };

  const handleSave = async () => {
    if (!activeCourse) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const id = await saveAttendanceSession({
        id: editingId || undefined,
        courseId: activeCourse.id,
        teacherId: userId,
        title: sheetTitle,
        dateLabel,
        records,
      });
      setEditingId(id);
      setNotice('Feuille de présence enregistrée.');
      const att = await fetchAttendanceSessions(activeCourse.id, userId, isAdmin);
      setSessions(att);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const presentCount = records.filter((r) => r.status === 'present').length;
  const lateCount = records.filter((r) => r.status === 'late').length;
  const absentCount = records.filter((r) => r.status === 'absent').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Suivi de présence · Historique des appels
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 tracking-tight mt-1">
            Présence & appels
          </h2>
        </div>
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
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 text-sm text-red-900 bg-red-50 border border-red-200 rounded-xl">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block text-xs font-medium text-slate-700">
              Intitulé de la séance
              <input
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F4F6F9] px-3.5 py-2 text-sm text-slate-900 focus:bg-white"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Date
              <input
                type="date"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F4F6F9] px-3 py-2 text-sm text-slate-900 focus:bg-white"
              />
            </label>
          </div>

          <form onSubmit={handleAddManualStudent} className="flex gap-2">
            <input
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              placeholder="Ajouter un étudiant (nom complet)…"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Ajouter
            </button>
          </form>

          {records.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <UserCheck className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-600">
                Ajoutez des étudiants ci-dessus ou attendez leur inscription au cours pour faire l’appel.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {records.map((r) => (
                <div
                  key={r.studentId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <span className="text-sm font-medium text-slate-900">{r.studentName}</span>
                  <div className="flex items-center gap-1.5" role="group" aria-label={`Statut de ${r.studentName}`}>
                    {STATUS_META.map(({ value, label, Icon }) => {
                      const active = r.status === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setStudentStatus(r.studentId, value)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-xl border transition-colors ${
                            active
                              ? value === 'present'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : value === 'late'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-red-700 text-white border-red-700'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 tabular-nums">
              Présents : {presentCount} · Retards : {lateCount} · Absents : {absentCount}
            </p>
            <button
              type="button"
              disabled={saving || records.length === 0}
              onClick={() => void handleSave()}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Enregistrement…' : editingId ? 'Mettre à jour l’appel' : 'Enregistrer l’appel'}
            </button>
          </div>
        </div>

        {/* History */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display text-slate-900">
              Historique ({sessions.length})
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setSheetTitle('Appel de la séance');
                  setDateLabel(new Date().toISOString().slice(0, 10));
                  void loadData();
                }}
                className="text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                Nouvel appel
              </button>
            )}
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">Aucun appel enregistré pour ce cours.</p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => {
                const pCount = s.records.filter((r) => r.status === 'present').length;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setEditingId(s.id);
                      setSheetTitle(s.title);
                      setDateLabel(s.dateLabel);
                      setRecords(s.records);
                    }}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors ${
                      editingId === s.id
                        ? 'border-blue-700 bg-blue-50/60'
                        : 'border-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-sm font-medium text-slate-900 truncate">{s.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {s.dateLabel} · {pCount}/{s.records.length} présents
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
