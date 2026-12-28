import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import {
  deleteUserAsAdmin,
  fetchActiveVideoRooms,
  fetchAllUsersForAdmin,
  setUserRoleAsAdmin,
} from '../lib/adminService';
import {
  createCourse,
  deleteCourse,
  updateCoursePublishState,
} from '../lib/classroomService';
import { formatShortTime, getInitials, getReadableError } from '../lib/validation';
import {
  formatEmploymentStatus,
  formatMaritalStatus,
  formatWhatsappHref,
} from '../lib/registrationService';
import {
  assignCourseToTeacher,
  buildTeacherInviteLink,
  createTeacherInvite,
  deleteTeacherInvite,
  fetchTeacherInvites,
  revokeTeacherInvite,
} from '../lib/teacherInviteService';
import { InviteModal } from './InviteModal';
import type {
  ActiveRoomSummary,
  AdminUserEntry,
  Course,
  CourseImageKey,
  SimulationType,
  TeacherInvite,
  UserRole,
} from '../types';

interface AdminDashboardViewProps {
  adminUid: string;
  adminName: string;
  courses: Course[];
  onCoursesChanged: () => Promise<void>;
  onOpenCourse: (courseId: string, target: 'courses' | 'video' | 'messages') => void;
}

export function AdminDashboardView({
  adminUid,
  adminName,
  courses,
  onCoursesChanged,
  onOpenCourse,
}: AdminDashboardViewProps) {
  const [subTab, setSubTab] = useState<'users' | 'classes' | 'invites' | 'live'>('users');
  const [users, setUsers] = useState<AdminUserEntry[]>([]);
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [invites, setInvites] = useState<TeacherInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [inviteIntendedName, setInviteIntendedName] = useState('');
  const [inviteSubject, setInviteSubject] = useState('');
  const [inviteCourseId, setInviteCourseId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'teacher' | 'student'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [inviteCourse, setInviteCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create class form
  const [showNewClass, setShowNewClass] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cSubject, setCSubject] = useState('Intelligence Artificielle');
  const [cLevel, setCLevel] = useState('Débutant');
  const [cRoom, setCRoom] = useState('');
  const [cSummary, setCSummary] = useState('');
  const [cSim, setCSim] = useState<SimulationType>('ai');
  const [cImage, setCImage] = useState<CourseImageKey>('ai');
  const [cPublished, setCPublished] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    setError(null);
    try {
      const list = await fetchAllUsersForAdmin();
      setUsers(list);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const loadActiveRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const rooms = await fetchActiveVideoRooms();
      setActiveRooms(rooms);
    } catch {
      // Non-blocking
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  const loadInvites = useCallback(async () => {
    setLoadingInvites(true);
    try {
      const list = await fetchTeacherInvites();
      setInvites(list);
    } catch {
      // Non-blocking
    } finally {
      setLoadingInvites(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
    void loadActiveRooms();
    void loadInvites();
  }, [loadUsers, loadActiveRooms, loadInvites]);

  const teacherCount = users.filter((u) => u.role === 'teacher').length;
  const studentCount = users.filter((u) => u.role === 'student').length;
  const publishedCount = courses.filter((c) => c.isPublished).length;
  const liveInCallTotal = activeRooms.reduce((sum, r) => sum + r.inCallCount, 0);

  const roomByCode = useMemo(() => {
    const map = new Map<string, ActiveRoomSummary>();
    for (const r of activeRooms) map.set(r.roomCode, r);
    return map;
  }, [activeRooms]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const handleToggleRole = async (person: AdminUserEntry) => {
    if (person.uid === adminUid) return;
    const nextRole: UserRole = person.role === 'teacher' ? 'student' : 'teacher';
    setBusyId(person.uid);
    setError(null);
    setNotice(null);
    try {
      await setUserRoleAsAdmin({
        uid: person.uid,
        displayName: person.displayName,
        nextRole,
        adminUid,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === person.uid
            ? { ...u, role: nextRole, hasTeacherRecord: nextRole === 'teacher' }
            : u
        )
      );
      setNotice(
        `${person.displayName} est maintenant ${nextRole === 'teacher' ? 'enseignant' : 'étudiant'}.`
      );
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (person: AdminUserEntry) => {
    if (person.uid === adminUid) return;
    setBusyId(person.uid);
    setError(null);
    setNotice(null);
    try {
      await deleteUserAsAdmin(person.uid, person.hasTeacherRecord);
      setUsers((prev) => prev.filter((u) => u.uid !== person.uid));
      setConfirmDeleteUserId(null);
      setNotice(`Le profil de ${person.displayName} a été supprimé.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePublish = async (course: Course) => {
    setBusyId(course.id);
    setError(null);
    setNotice(null);
    try {
      await updateCoursePublishState(course.id, !course.isPublished);
      await onCoursesChanged();
      setNotice(
        `Classe « ${course.title} » passée en ${!course.isPublished ? 'publiée' : 'brouillon'}.`
      );
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCourse = async (course: Course) => {
    setBusyId(course.id);
    setError(null);
    setNotice(null);
    try {
      await deleteCourse(course.id);
      setConfirmDeleteCourseId(null);
      await onCoursesChanged();
      setNotice(`La classe « ${course.title} » a été supprimée.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('new-class');
    setError(null);
    setNotice(null);
    try {
      await createCourse({
        title: cTitle,
        subject: cSubject,
        level: cLevel,
        summary: cSummary,
        roomCode: cRoom || `${cSubject.slice(0, 4)}-${Math.floor(100 + Math.random() * 899)}`,
        simulationType: cSim,
        imageKey: cImage,
        teacherId: adminUid,
        teacherName: adminName,
        isPublished: cPublished,
      });
      setCTitle('');
      setCSummary('');
      setCRoom('');
      setShowNewClass(false);
      await onCoursesChanged();
      setNotice('Nouvelle classe créée avec succès.');
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const teachersList = useMemo(
    () => users.filter((u) => u.role === 'teacher'),
    [users]
  );

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setError('Impossible de copier dans le presse-papiers.');
    }
  };

  const handleCreateTeacherInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-invite');
    setError(null);
    setNotice(null);
    try {
      const matchedCourse = courses.find((c) => c.id === inviteCourseId);
      const created = await createTeacherInvite({
        adminUid,
        intendedName: inviteIntendedName,
        assignedSubject: inviteSubject || matchedCourse?.subject || '',
        assignedCourseId: matchedCourse?.id || '',
        assignedCourseTitle: matchedCourse?.title || '',
      });
      setInvites((prev) => [created, ...prev]);
      setInviteIntendedName('');
      setInviteSubject('');
      setInviteCourseId('');
      setNotice(`Invitation enseignant créée : ${created.code}`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeInvite = async (code: string) => {
    setBusyId(code);
    setError(null);
    setNotice(null);
    try {
      await revokeTeacherInvite(code);
      setInvites((prev) =>
        prev.map((inv) => (inv.code === code ? { ...inv, status: 'revoked' } : inv))
      );
      setNotice(`Invitation ${code} révoquée.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteInvite = async (code: string) => {
    setBusyId(code);
    setError(null);
    setNotice(null);
    try {
      await deleteTeacherInvite(code);
      setInvites((prev) => prev.filter((inv) => inv.code !== code));
      setNotice(`Invitation ${code} supprimée.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignCourseTeacher = async (course: Course, nextTeacherId: string) => {
    const targetTeacher = teachersList.find((t) => t.uid === nextTeacherId);
    if (!targetTeacher || targetTeacher.uid === course.teacherId) return;
    setBusyId(`assign-${course.id}`);
    setError(null);
    setNotice(null);
    try {
      await assignCourseToTeacher(course.id, targetTeacher.uid, targetTeacher.displayName);
      await onCoursesChanged();
      setNotice(`Classe « ${course.title} » attribuée à ${targetTeacher.displayName}.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshAll = () => {
    void loadUsers();
    void loadActiveRooms();
    void loadInvites();
    void onCoursesChanged();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            Administration Vokam
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 tracking-tight mt-1">
            Inscrits, classes & direct
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('classes');
              setShowNewClass(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Créer une classe
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Personnes inscrites
          </p>
          <p className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 mt-1 tabular-nums">
            {users.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {teacherCount} prof{teacherCount > 1 ? 's' : ''} · {studentCount} étudiant{studentCount > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            Classes créées
          </p>
          <p className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 mt-1 tabular-nums">
            {courses.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {publishedCount} publiée{publishedCount > 1 ? 's' : ''} · {courses.length - publishedCount} brouillon
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" />
            Salles actives
          </p>
          <p className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 mt-1 tabular-nums">
            {activeRooms.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {liveInCallTotal} en visioconférence
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            Enseignants actifs
          </p>
          <p className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 mt-1 tabular-nums">
            {teacherCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Accès création & monitoring
          </p>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl">
          {error}
        </div>
      )}

      {notice && (
        <div className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl">
          {notice}
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit overflow-x-auto max-w-full" role="tablist">
        {[
          { id: 'users', label: `Personnes inscrites (${users.length})` },
          { id: 'classes', label: `Classes (${courses.length})` },
          { id: 'invites', label: `Invitations profs (${invites.filter((i) => i.status === 'pending').length})` },
          { id: 'live', label: `Visios actives (${activeRooms.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[38px] ${
              subTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: REGISTERED USERS */}
      {subTab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par nom ou e-mail…"
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 text-slate-900"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {[
                { id: 'all', label: 'Tous' },
                { id: 'teacher', label: 'Enseignants' },
                { id: 'student', label: 'Étudiants' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoleFilter(f.id as typeof roleFilter)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    roleFilter === f.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loadingUsers ? (
            <p className="text-sm text-slate-500 p-8 text-center">Chargement des inscrits…</p>
          ) : filteredUsers.length === 0 ? (
            <p className="text-sm text-slate-500 p-8 text-center">
              Aucun utilisateur ne correspond à cette recherche.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredUsers.map((person) => {
                const isSelf = person.uid === adminUid;
                const isBusy = busyId === person.uid;
                const confirmingDelete = confirmDeleteUserId === person.uid;

                return (
                  <div
                    key={person.uid}
                    className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                          person.role === 'teacher'
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {getInitials(person.displayName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {person.displayName}
                          </p>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-blue-700">
                              · Administrateur
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {person.email || 'E-mail non renseigné'} · Inscrit le{' '}
                          {formatShortTime(person.createdAt)}
                        </p>
                        {person.registration ? (
                          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                            <span>
                              <strong className="font-medium text-slate-800">{person.registration.age} ans</strong> ·{' '}
                              {formatMaritalStatus(person.registration.maritalStatus)}
                            </span>
                            {formatWhatsappHref(person.registration.whatsapp) ? (
                              <a
                                href={formatWhatsappHref(person.registration.whatsapp)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-emerald-700 hover:underline"
                              >
                                WhatsApp : {person.registration.whatsapp}
                              </a>
                            ) : (
                              <span className="font-mono">WhatsApp : {person.registration.whatsapp}</span>
                            )}
                            <span>
                              {formatEmploymentStatus(person.registration.employmentStatus)}
                              {person.registration.jobTitle ? ` (${person.registration.jobTitle})` : ''}
                            </span>
                            <span>
                              {person.registration.selectedCourseIds.length} cours choisi
                              {person.registration.selectedCourseIds.length > 1 ? 's' : ''}
                            </span>
                            {person.registration.selectedDomains.length > 0 && (
                              <span className="text-blue-700">
                                {person.registration.selectedDomains.slice(0, 3).join(', ')}
                                {person.registration.selectedDomains.length > 3 ? '…' : ''}
                              </span>
                            )}
                            {person.registration.hasPassword && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <Lock className="w-3 h-3" />
                                Mot de passe défini
                              </span>
                            )}
                          </div>
                        ) : (
                          person.role === 'student' && (
                            <p className="mt-1 text-[11px] text-amber-700">
                              Dossier d’inscription non encore complété
                            </p>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 md:justify-end">
                      <span
                        className={`text-xs font-medium px-2.5 py-1 rounded-lg ${
                          person.role === 'teacher'
                            ? 'bg-blue-50 text-blue-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {person.role === 'teacher' ? 'Enseignant' : 'Étudiant'}
                      </span>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleRole(person)}
                            className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {person.role === 'teacher'
                              ? 'Passer étudiant'
                              : 'Nommer enseignant'}
                          </button>

                          {confirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteUser(person)}
                                className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl bg-red-700 text-white hover:bg-red-800"
                              >
                                Confirmer
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(null)}
                                className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                              >
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Supprimer ${person.displayName}`}
                              onClick={() => setConfirmDeleteUserId(person.uid)}
                              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CLASSES MANAGEMENT */}
      {subTab === 'classes' && (
        <div className="space-y-4">
          {showNewClass && (
            <form
              onSubmit={(e) => void handleCreateClass(e)}
              className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold font-display text-slate-900">
                  Créer une nouvelle classe
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewClass(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Fermer
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="block text-xs font-medium text-slate-700">
                  Titre de la classe
                  <input
                    required
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="Ex. Algèbre linéaire"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Matière
                  <input
                    required
                    value={cSubject}
                    onChange={(e) => setCSubject(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Niveau
                  <input
                    required
                    value={cLevel}
                    onChange={(e) => setCLevel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Code de salle
                  <input
                    value={cRoom}
                    onChange={(e) => setCRoom(e.target.value)}
                    placeholder="Ex. MATH-501"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono uppercase text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Atelier interactif
                  <select
                    value={cSim}
                    onChange={(e) => setCSim(e.target.value as SimulationType)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
                  >
                    <option value="ai">Atelier IA &amp; Prompting</option>
                    <option value="coding">Atelier Programmation sécurisée</option>
                    <option value="editing">Atelier Montage vidéo</option>
                    <option value="cyber">Atelier Cybersécurité</option>
                    <option value="pentesting">Lab Pentesting OWASP</option>
                    <option value="quadratic">Courbe quadratique</option>
                    <option value="circuit">Circuit &amp; Loi d’Ohm</option>
                    <option value="steps">Atelier de synthèse</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Illustration
                  <select
                    value={cImage}
                    onChange={(e) => setCImage(e.target.value as CourseImageKey)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
                  >
                    <option value="ai">Intelligence Artificielle</option>
                    <option value="coding">Programmation</option>
                    <option value="editing">Montage vidéo</option>
                    <option value="cyber">Cybersécurité</option>
                    <option value="pentesting">Pentesting</option>
                    <option value="network">Réseaux &amp; Systèmes</option>
                    <option value="studio">Studio</option>
                    <option value="math">Mathématiques</option>
                    <option value="physics">Physique</option>
                    <option value="literature">Lettres</option>
                  </select>
                </label>
              </div>
              <label className="block text-xs font-medium text-slate-700">
                Description
                <textarea
                  required
                  rows={2}
                  value={cSummary}
                  onChange={(e) => setCSummary(e.target.value)}
                  placeholder="Objectifs de la classe et programme prévu…"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={cPublished}
                    onChange={(e) => setCPublished(e.target.checked)}
                    className="rounded"
                  />
                  Publier immédiatement pour les étudiants
                </label>
                <button
                  type="submit"
                  disabled={busyId === 'new-class'}
                  className="min-h-[42px] px-5 py-2 text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:opacity-50"
                >
                  {busyId === 'new-class' ? 'Création…' : 'Enregistrer la classe'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {courses.length === 0 ? (
              <p className="text-sm text-slate-500 p-8 text-center">
                Aucune classe créée pour le moment.
              </p>
            ) : (
              courses.map((course) => {
                const room = roomByCode.get(course.roomCode);
                const confirming = confirmDeleteCourseId === course.id;
                const isBusy = busyId === course.id;

                return (
                  <div
                    key={course.id}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-medium text-slate-700">
                          {course.roomCode}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">
                          {course.subject} · {course.level}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`font-medium ${
                            course.isPublished ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {course.isPublished ? 'Publiée' : 'Brouillon'}
                        </span>
                        {course.isCommonCore && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-medium">
                            {course.commonCoreGroup || 'Tronc commun'}
                          </span>
                        )}
                        {course.aiAutoReplyEnabled && (
                          <span className="px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200 text-[11px] font-medium">
                            IA Vokam auto
                          </span>
                        )}
                        {room && room.inCallCount > 0 && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                              <Radio className="w-3 h-3" />
                              {room.inCallCount} en visio
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-semibold font-display text-slate-900 truncate">
                        {course.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>Enseignant :</span>
                        {teachersList.length > 0 ? (
                          <select
                            aria-label={`Assigner un enseignant à ${course.title}`}
                            disabled={busyId === `assign-${course.id}`}
                            value={course.teacherId}
                            onChange={(e) => void handleAssignCourseTeacher(course, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            {!teachersList.some((t) => t.uid === course.teacherId) && (
                              <option value={course.teacherId}>{course.teacherName}</option>
                            )}
                            {teachersList.map((t) => (
                              <option key={t.uid} value={t.uid}>
                                {t.displayName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-medium text-slate-700">{course.teacherName}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInviteCourse(course)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Inviter
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenCourse(course.id, 'video')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl bg-blue-50 text-blue-800 hover:bg-blue-100"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Monitorer
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenCourse(course.id, 'courses')}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        Ouvrir
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePublish(course)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {course.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            Masquer
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            Publier
                          </>
                        )}
                      </button>

                      {confirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteCourse(course)}
                            className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl bg-red-700 text-white hover:bg-red-800"
                          >
                            Confirmer
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourseId(null)}
                            className="min-h-[38px] px-2 text-xs text-slate-600"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Supprimer ${course.title}`}
                          onClick={() => setConfirmDeleteCourseId(course.id)}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TEACHER INVITES */}
      {subTab === 'invites' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateTeacherInvite(e)}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700 shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold font-display text-slate-900">
                  Inviter un enseignant par code ou lien
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Générez un code unique à partager. L’enseignant devra compléter son inscription avant d’enseigner la matière ou classe planifiée.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block text-xs font-medium text-slate-700">
                Nom prévu (optionnel)
                <input
                  value={inviteIntendedName}
                  onChange={(e) => setInviteIntendedName(e.target.value)}
                  placeholder="Ex. Prof. Marie Laurent"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Matière prévue (optionnel)
                <input
                  value={inviteSubject}
                  onChange={(e) => setInviteSubject(e.target.value)}
                  placeholder="Ex. Cybersécurité, IA…"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Classe planifiée (optionnel)
                <select
                  value={inviteCourseId}
                  onChange={(e) => setInviteCourseId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
                >
                  <option value="">Aucune (choix ultérieur)</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.roomCode})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyId === 'create-invite'}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {busyId === 'create-invite' ? 'Génération…' : 'Générer une invitation'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {loadingInvites ? (
              <p className="text-sm text-slate-500 p-8 text-center">Chargement des invitations…</p>
            ) : invites.length === 0 ? (
              <p className="text-sm text-slate-500 p-8 text-center">
                Aucune invitation enseignant générée pour le moment.
              </p>
            ) : (
              invites.map((inv) => {
                const isBusy = busyId === inv.code;
                const link = buildTeacherInviteLink(inv.code);
                const statusBadge =
                  inv.status === 'pending'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : inv.status === 'used'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200';
                const statusLabel =
                  inv.status === 'pending'
                    ? 'En attente'
                    : inv.status === 'used'
                      ? 'Utilisé'
                      : 'Révoqué';

                return (
                  <div
                    key={inv.code}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {inv.code}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${statusBadge}`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {[
                          inv.intendedName && `Pour : ${inv.intendedName}`,
                          inv.assignedSubject && `Matière : ${inv.assignedSubject}`,
                          inv.assignedCourseTitle && `Classe : ${inv.assignedCourseTitle}`,
                          inv.usedByName && `Activé par : ${inv.usedByName}`,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Invitation générale enseignant'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {inv.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(`code-${inv.code}`, inv.code)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                          >
                            {copiedKey === `code-${inv.code}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedKey === `code-${inv.code}` ? 'Copié' : 'Copier code'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(`link-${inv.code}`, link)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl bg-blue-50 text-blue-800 hover:bg-blue-100"
                          >
                            {copiedKey === `link-${inv.code}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5" />
                            )}
                            {copiedKey === `link-${inv.code}` ? 'Lien copié' : 'Copier le lien'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRevokeInvite(inv.code)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl border border-amber-200 text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Révoquer
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Supprimer ${inv.code}`}
                        onClick={() => void handleDeleteInvite(inv.code)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LIVE ROOMS MONITORING */}
      {subTab === 'live' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
          {loadingRooms ? (
            <p className="text-sm text-slate-500 p-8 text-center">Vérification des salles…</p>
          ) : activeRooms.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Video className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                Aucune salle de visioconférence ouverte actuellement
              </p>
              <p className="text-xs text-slate-500">
                Dès qu’un enseignant ou un étudiant rejoint une salle, son activité apparaît ici en temps réel.
              </p>
            </div>
          ) : (
            activeRooms.map((room) => {
              const matched = courses.find((c) => c.roomCode === room.roomCode);
              return (
                <div
                  key={room.roomCode}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900">
                        Salle {room.roomCode}
                      </span>
                      {room.videoLocked && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Lock className="w-3.5 h-3.5" />
                          Verrouillée
                        </span>
                      )}
                      {room.raisedHandsCount > 0 && (
                        <span className="text-amber-700 font-medium">
                          · {room.raisedHandsCount} main(s) levée(s)
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-800">
                      {matched ? matched.title : 'Salle de cours'}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {room.participantCount} présent(s) · {room.inCallCount} en visio
                      {room.activeLesson ? ` · Leçon : ${room.activeLesson.title}` : ''}
                    </p>
                  </div>

                  {matched && (
                    <button
                      type="button"
                      onClick={() => onOpenCourse(matched.id, 'video')}
                      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800"
                    >
                      <Video className="w-4 h-4" />
                      Rejoindre / Monitorer
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {inviteCourse && (
        <InviteModal
          course={inviteCourse}
          initialMode="video"
          userId={adminUid}
          userName={adminName}
          effectiveRole="teacher"
          isAdmin={true}
          onClose={() => setInviteCourse(null)}
        />
      )}
    </div>
  );
}
