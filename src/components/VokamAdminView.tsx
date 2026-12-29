import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileCheck2,
  Flag,
  Megaphone,
  MessageSquareShare,
  Plus,
  ScrollText,
  Settings,
  Shield,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../lib/AuthContext';
import {
  DEFAULT_PLATFORM_SETTINGS,
  deleteAnnouncement,
  deleteChildProfile,
  deleteConcoursItem,
  fetchAdminLogs,
  fetchAllChildProfilesForAdmin,
  fetchAllVerificationDocs,
  fetchAnnouncements,
  fetchConcoursItems,
  fetchDelegatedAdmins,
  fetchEscrowPayments,
  fetchFinalExamAttempts,
  fetchPlatformSettings,
  fetchTutorProfiles,
  fetchVokamReports,
  fetchVokamSessions,
  logAdminAction,
  promoteUserToAdmin,
  removeUserFromAdmin,
  reviewVerificationDoc,
  saveAnnouncement,
  saveConcoursItem,
  saveFinalExamAttempt,
  savePlatformSettings,
  updateEscrowPayment,
  updateVokamReport,
  upsertTutorProfile,
} from '../lib/vokamService';
import { fetchAllCertificatesForAdmin, revokeCertificate } from '../lib/certificateService';
import {
  createWhatsAppQueue,
  fetchAllWhatsAppQueuesForAdmin,
  isQueueOverdue24h,
} from '../lib/whatsappQueueService';
import { formatFcfa, formatVokamDate } from '../lib/vokamConfig';
import type {
  AdminAuditLog,
  ChildProfile,
  ConcoursRecord,
  EscrowPayment,
  TutorProfile,
  VerificationDoc,
  VokamAnnouncement,
  VokamCertificate,
  VokamFinalExamAttempt,
  VokamPlatformSettings,
  VokamReport,
  VokamSessionRecord,
  WhatsAppQueue,
} from '../types/vokam';

interface VokamAdminViewProps {
  onOpenQueue: (queue: WhatsAppQueue) => void;
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'verifications'
  | 'concours'
  | 'finance'
  | 'reports'
  | 'certs'
  | 'announcements'
  | 'settings'
  | 'queues'
  | 'logs';

export const VokamAdminView: React.FC<VokamAdminViewProps> = ({ onOpenQueue }) => {
  const { lang, t } = useLanguage();
  const { user, profile, isAdmin, isPrimaryAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [msg, setMsg] = useState('');

  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [admins, setAdmins] = useState<Array<{ uid: string; email: string; displayName: string; promotedBy: string }>>([]);
  const [verifs, setVerifs] = useState<VerificationDoc[]>([]);
  const [concours, setConcours] = useState<ConcoursRecord[]>([]);
  const [sessions, setSessions] = useState<VokamSessionRecord[]>([]);
  const [payments, setPayments] = useState<EscrowPayment[]>([]);
  const [examAttempts, setExamAttempts] = useState<VokamFinalExamAttempt[]>([]);
  const [reports, setReports] = useState<VokamReport[]>([]);
  const [certs, setCerts] = useState<VokamCertificate[]>([]);
  const [announcements, setAnnouncements] = useState<VokamAnnouncement[]>([]);
  const [settings, setSettings] = useState<VokamPlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [queues, setQueues] = useState<WhatsAppQueue[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);

  // Form helpers
  const [promoteUid, setPromoteUid] = useState('');
  const [promoteEmail, setPromoteEmail] = useState('');
  const [promoteName, setPromoteName] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [certSearch, setCertSearch] = useState('');
  const [newConcoursName, setNewConcoursName] = useState('');
  const [newConcoursCountry, setNewConcoursCountry] = useState('Cameroun');
  const [newConcoursDate, setNewConcoursDate] = useState('2027-07-15');
  const [annTitleFr, setAnnTitleFr] = useState('');
  const [annTitleEn, setAnnTitleEn] = useState('');
  const [annBodyFr, setAnnBodyFr] = useState('');
  const [annBodyEn, setAnnBodyEn] = useState('');
  const [annAudience, setAnnAudience] = useState<VokamAnnouncement['audience']>('all');

  const loadAll = async () => {
    if (!user || !isAdmin) return;
    const results = await Promise.allSettled([
      fetchTutorProfiles(),
      fetchDelegatedAdmins(),
      fetchAllVerificationDocs(),
      fetchConcoursItems(),
      fetchVokamSessions(user.uid, true),
      fetchEscrowPayments(user.uid, true),
      fetchFinalExamAttempts(user.uid, true),
      fetchVokamReports(),
      fetchAllCertificatesForAdmin(),
      fetchAnnouncements(),
      fetchPlatformSettings(),
      fetchAllWhatsAppQueuesForAdmin(),
      fetchAdminLogs(),
      fetchAllChildProfilesForAdmin(),
    ]);
    let failedCount = 0;
    const pick = <T,>(idx: number, setter: (v: T) => void) => {
      const r = results[idx];
      if (r.status === 'fulfilled') setter(r.value as T);
      else failedCount += 1;
    };
    pick(0, setTutors);
    pick(1, setAdmins);
    pick(2, setVerifs);
    pick(3, setConcours);
    pick(4, setSessions);
    pick(5, setPayments);
    pick(6, setExamAttempts);
    pick(7, setReports);
    pick(8, setCerts);
    pick(9, setAnnouncements);
    pick(10, setSettings);
    pick(11, setQueues);
    pick(12, setLogs);
    pick(13, setChildren);
    if (failedCount > 0) {
      setMsg(
        t(
          `Certaines données n’ont pas pu être chargées (${failedCount} section(s)).`,
          `Some admin sections failed to load (${failedCount} section(s)).`
        )
      );
    }
  };

  useEffect(() => {
    void loadAll();
  }, [user?.uid, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
        <Shield className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {t('Accès réservé aux administrateurs Vokam', 'Vokam administrator access only')}
        </h2>
      </div>
    );
  }

  const audit = async (action: string, target: string, details: string) => {
    if (!user) return;
    try {
      await logAdminAction(user.uid, profile?.displayName || user.email || 'Admin', action, target, details);
      const updated = await fetchAdminLogs();
      setLogs(updated);
    } catch {
      // ignore non-critical audit read failure
    }
  };

  const handlePromoteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !promoteUid.trim() || !promoteEmail.trim()) return;
    try {
      await promoteUserToAdmin(promoteUid.trim(), promoteEmail.trim(), promoteName.trim() || promoteEmail.trim(), user.uid);
      await audit('PROMOTE_ADMIN', promoteEmail.trim(), promoteUid.trim());
      setPromoteUid('');
      setPromoteEmail('');
      setPromoteName('');
      setAdmins(await fetchDelegatedAdmins());
      setMsg(t('Administrateur ajouté.', 'Administrator promoted.'));
    } catch {
      setMsg(t('Impossible d’ajouter cet administrateur.', 'Could not promote this administrator.'));
    }
  };

  const handleRemoveAdmin = async (uid: string, email: string) => {
    try {
      await removeUserFromAdmin(uid);
      await audit('REMOVE_ADMIN', email, uid);
      setAdmins((prev) => prev.filter((a) => a.uid !== uid));
      setMsg(t('Rôle administrateur retiré.', 'Administrator role removed.'));
    } catch {
      setMsg(t('Impossible de retirer ce rôle administrateur.', 'Could not remove administrator role.'));
    }
  };

  const handleReviewDoc = async (docItem: VerificationDoc, decision: 'approved' | 'rejected') => {
    if (!user) return;
    const reason = rejectReasons[docItem.uid] || '';
    try {
      await reviewVerificationDoc(docItem.uid, decision, reason, user.uid);
      await audit(decision === 'approved' ? 'VERIFY_APPROVE' : 'VERIFY_REJECT', docItem.displayName, reason);
      setVerifs((prev) =>
        prev.map((v) => (v.uid === docItem.uid ? { ...v, status: decision, rejectionReason: reason } : v))
      );
      const tutor = tutors.find((x) => x.uid === docItem.uid);
      if (tutor?.whatsapp) {
        const q = await createWhatsAppQueue({
          kind: 'verification_result',
          title: t(`Vérification : ${docItem.displayName}`, `Verification: ${docItem.displayName}`),
          teacherId: user.uid,
          teacherName: 'Admin Vokam',
          recipients: [
            {
              id: `v_${docItem.uid}`,
              studentId: docItem.uid,
              studentName: docItem.displayName,
              parentLabel: docItem.displayName,
              phone: tutor.whatsapp,
              parentLang: lang,
              message:
                decision === 'approved'
                  ? lang === 'en'
                    ? `Hello ${docItem.displayName}, your Vokam profile is now Verified!`
                    : `Bonjour ${docItem.displayName}, votre profil Vokam est désormais Vérifié !`
                  : lang === 'en'
                  ? `Hello ${docItem.displayName}, your Vokam verification needs updates: ${reason || 'unclear documents'}.`
                  : `Bonjour ${docItem.displayName}, votre vérification Vokam nécessite un complément : ${reason || 'documents illisibles'}.`,
              status: 'pending',
            },
          ],
        });
        onOpenQueue(q);
      }
      setMsg(t('Décision enregistrée.', 'Decision saved.'));
    } catch {
      setMsg(t('Impossible d’enregistrer la décision de vérification.', 'Could not save verification decision.'));
    }
  };

  const handleResolveDispute = async (p: EscrowPayment, mode: 'release' | 'refund') => {
    const patch: Partial<EscrowPayment> =
      mode === 'release'
        ? {
            status: 'released',
            amountReleasedXaf: p.amountBlockedXaf,
            amountRefundXaf: 0,
            adminResolutionNote: t('Libéré par l’admin après vérification.', 'Released by admin after review.'),
          }
        : {
            status: 'refunded',
            amountReleasedXaf: 0,
            amountRefundXaf: p.amountBlockedXaf,
            adminResolutionNote: t('Remboursé par l’admin après vérification.', 'Refunded by admin after review.'),
          };
    try {
      await updateEscrowPayment(p.id, patch);
      await audit(`DISPUTE_${mode.toUpperCase()}`, p.id, p.label);
      setPayments((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
      setMsg(t('Litige résolu.', 'Dispute resolved.'));
    } catch {
      setMsg(t('Impossible de résoudre le litige pour le moment.', 'Could not resolve dispute right now.'));
    }
  };

  const exportPaymentsCsv = () => {
    const header = 'ID,Label,Method,BlockedXAF,ReleasedXAF,RefundXAF,Status\n';
    const rows = payments
      .map(
        (p) =>
          `"${p.id}","${p.label.replace(/"/g, '""')}","${p.method}",${p.amountBlockedXaf},${p.amountReleasedXaf},${p.amountRefundXaf},"${p.status}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vokam-paiements-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddConcours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConcoursName.trim()) return;
    const id = `cnc_${Date.now()}`;
    const item: ConcoursRecord = {
      id,
      code: newConcoursName.trim().slice(0, 10).toUpperCase(),
      nameFr: newConcoursName.trim(),
      nameEn: newConcoursName.trim(),
      countryFr: newConcoursCountry.trim() || 'Autre',
      countryEn: newConcoursCountry.trim() || 'Other',
      examDateIso: newConcoursDate,
      subjectsFr: ['Mathématiques', 'Culture générale'],
      subjectsEn: ['Mathematics', 'General knowledge'],
      weeklyPlan: [],
      pastPapers: [],
      isFeatured: false,
      isHidden: false,
    };
    try {
      await saveConcoursItem(item);
      await audit('ADD_CONCOURS', item.nameFr, item.countryFr);
      setConcours((prev) => [item, ...prev]);
      setNewConcoursName('');
      setMsg(t('Concours ajouté.', 'Exam added.'));
    } catch {
      setMsg(t('Impossible d’ajouter ce concours.', 'Could not add exam.'));
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitleFr.trim() && !annTitleEn.trim()) return;
    const ann: VokamAnnouncement = {
      id: `ann_${Date.now()}`,
      audience: annAudience,
      titleFr: annTitleFr.trim() || annTitleEn.trim(),
      titleEn: annTitleEn.trim() || annTitleFr.trim(),
      bodyFr: annBodyFr.trim() || annBodyEn.trim(),
      bodyEn: annBodyEn.trim() || annBodyFr.trim(),
      expiresDateIso: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      isActive: true,
      createdAtMs: Date.now(),
    };
    try {
      await saveAnnouncement(ann);
      await audit('CREATE_ANNOUNCEMENT', ann.titleFr, ann.audience);
      setAnnouncements((prev) => [ann, ...prev]);
      setAnnTitleFr('');
      setAnnTitleEn('');
      setAnnBodyFr('');
      setAnnBodyEn('');
      setMsg(t('Annonce publiée.', 'Announcement published.'));
    } catch {
      setMsg(t('Impossible de publier l’annonce.', 'Could not publish announcement.'));
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await savePlatformSettings(settings);
      await audit('UPDATE_SETTINGS', 'global', `maintenance=${settings.maintenanceMode}`);
      setMsg(t('Paramètres enregistrés.', 'Settings saved.'));
    } catch {
      setMsg(t('Impossible d’enregistrer les paramètres.', 'Could not save settings.'));
    }
  };

  const overdueQueues = queues.filter(isQueueOverdue24h);
  const totalBlocked = payments.reduce((s, p) => s + p.amountBlockedXaf, 0);
  const totalReleased = payments.reduce((s, p) => s + p.amountReleasedXaf, 0);
  const pendingVerifs = verifs.filter((v) => v.status === 'pending').length;
  const openReports = reports.filter((r) => r.status === 'open').length;

  const tabs: Array<{ id: AdminTab; fr: string; en: string; icon: React.ReactNode }> = [
    { id: 'overview', fr: 'Tableau de bord', en: 'Dashboard', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'users', fr: 'Admins, Profs & Enfants', en: 'Admins, Tutors & Kids', icon: <Users className="w-4 h-4" /> },
    { id: 'verifications', fr: `Vérifications (${pendingVerifs})`, en: `Checks (${pendingVerifs})`, icon: <FileCheck2 className="w-4 h-4" /> },
    { id: 'concours', fr: 'Concours', en: 'Exams', icon: <Award className="w-4 h-4" /> },
    { id: 'finance', fr: 'Paiements & Litiges', en: 'Payments & Disputes', icon: <Wallet className="w-4 h-4" /> },
    { id: 'reports', fr: `Signalements (${openReports})`, en: `Reports (${openReports})`, icon: <Flag className="w-4 h-4" /> },
    { id: 'certs', fr: 'Certificats', en: 'Certificates', icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'announcements', fr: 'Annonces', en: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'queues', fr: `Files WhatsApp (${overdueQueues.length})`, en: `WA Queues (${overdueQueues.length})`, icon: <MessageSquareShare className="w-4 h-4" /> },
    { id: 'settings', fr: 'Paramètres', en: 'Settings', icon: <Settings className="w-4 h-4" /> },
    { id: 'logs', fr: 'Journal', en: 'Audit log', icon: <ScrollText className="w-4 h-4" /> },
  ];

  const maxBar = Math.max(1, sessions.length, tutors.length, children.length, payments.length, certs.length);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Shield className="w-6 h-6 text-violet-600" />
            {t('Administration Vokam', 'Vokam Administration')}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isPrimaryAdmin
              ? t('Administrateur principal', 'Primary administrator')
              : t('Administrateur délégué', 'Delegated administrator')}
          </p>
        </div>
        {overdueQueues.length > 0 && (
          <div className="rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 px-3 py-2 text-xs font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            {t(
              `${overdueQueues.length} file(s) WhatsApp > 24h`,
              `${overdueQueues.length} WhatsApp queue(s) > 24h`
            )}
          </div>
        )}
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          {msg}
        </div>
      )}

      {/* Horizontal scrollable tab bar for mobile */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              tab === item.id
                ? 'bg-[#0D1B32] dark:bg-[#E5A93C] text-[#FAF9F5] dark:text-[#0D1B32] shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {item.icon}
            {t(item.fr, item.en)}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: t('Admins', 'Admins'), value: admins.length },
              { label: t('Enseignants', 'Teachers'), value: tutors.length },
              { label: t('Enfants (familles)', 'Children (families)'), value: children.length },
              { label: t('Bloqué', 'Held'), value: formatFcfa(totalBlocked, lang) },
              { label: t('Libéré', 'Released'), value: formatFcfa(totalReleased, lang) },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="text-xs font-semibold text-slate-500">{kpi.label}</div>
                <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('Activité plateforme', 'Platform activity')}
            </h2>
            {[
              { label: t('Profils enseignants', 'Tutor profiles'), val: tutors.length, color: 'bg-blue-600' },
              { label: t('Profils enfants (familles)', 'Child profiles'), val: children.length, color: 'bg-cyan-600' },
              { label: t('Séances enregistrées', 'Recorded sessions'), val: sessions.length, color: 'bg-violet-600' },
              { label: t('Paiements suivis', 'Tracked payments'), val: payments.length, color: 'bg-emerald-600' },
              { label: t('Certificats émis', 'Issued certificates'), val: certs.length, color: 'bg-amber-500' },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span>{bar.label}</span>
                  <span>{bar.val}</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${bar.color}`}
                    style={{ width: `${Math.max(4, Math.round((bar.val / maxBar) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* USERS & MULTI-ADMIN */}
      {tab === 'users' && (
        <div className="space-y-5">
          <form
            onSubmit={handlePromoteAdmin}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-base font-bold">{t('Nommer un administrateur', 'Promote an administrator')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                required
                value={promoteUid}
                onChange={(e) => setPromoteUid(e.target.value)}
                placeholder="UID Firebase"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                required
                type="email"
                value={promoteEmail}
                onChange={(e) => setPromoteEmail(e.target.value)}
                placeholder="Email Google"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                value={promoteName}
                onChange={(e) => setPromoteName(e.target.value)}
                placeholder={t('Nom', 'Name')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <button type="submit" className="rounded-xl bg-violet-600 text-white text-xs font-bold py-2">
                {t('Ajouter admin', 'Add admin')}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
            <h3 className="text-sm font-bold">{t('Administrateurs délégués', 'Delegated admins')}</h3>
            {admins.length === 0 ? (
              <p className="text-xs text-slate-500">{t('Aucun admin délégué.', 'No delegated admins.')}</p>
            ) : (
              admins.map((a) => (
                <div key={a.uid} className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800">
                  <span>
                    <strong>{a.displayName}</strong> — {a.email}
                  </span>
                  <button
                    onClick={() => handleRemoveAdmin(a.uid, a.email)}
                    className="text-rose-600 font-bold"
                  >
                    {t('Retirer', 'Remove')}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold">{t('Enseignants', 'Teachers')} ({tutors.length})</h3>
            {tutors.map((tu) => (
              <div
                key={tu.uid}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs"
              >
                <div>
                  <strong className="text-sm">{tu.displayName}</strong> • {tu.city}{' '}
                  {tu.isVerified && <span className="text-emerald-600 font-bold">✓ {t('Vérifié', 'Verified')}</span>}
                  {tu.isSuspended && <span className="text-rose-600 font-bold"> • {t('Suspendu', 'Suspended')}</span>}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      try {
                        const next = { ...tu, isVerified: !tu.isVerified };
                        await upsertTutorProfile(next);
                        setTutors((prev) => prev.map((x) => (x.uid === tu.uid ? next : x)));
                        await audit('TOGGLE_VERIFY', tu.displayName, String(next.isVerified));
                      } catch {
                        setMsg(t('Impossible de modifier ce profil enseignant.', 'Could not update tutor profile.'));
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 font-bold"
                  >
                    {tu.isVerified ? t('Retirer badge', 'Unverify') : t('Vérifier', 'Verify')}
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        const next = { ...tu, isSuspended: !tu.isSuspended, suspendReason: !tu.isSuspended ? 'Modération admin' : '' };
                        await upsertTutorProfile(next);
                        setTutors((prev) => prev.map((x) => (x.uid === tu.uid ? next : x)));
                        await audit('TOGGLE_SUSPEND', tu.displayName, String(next.isSuspended));
                      } catch {
                        setMsg(t('Impossible de modifier le statut de l’enseignant.', 'Could not update tutor status.'));
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 font-bold"
                  >
                    {tu.isSuspended ? t('Réactiver', 'Restore') : t('Suspendre', 'Suspend')}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">
                {t('Enfants & profils famille', 'Children & family profiles')} ({children.length})
              </h3>
              <span className="text-[11px] text-slate-500">
                {t('Les codes PIN restent strictement chiffrés et privés.', 'PINs remain hashed and strictly private.')}
              </span>
            </div>
            {children.length === 0 ? (
              <p className="text-xs text-slate-500">
                {t('Aucun profil enfant enregistré pour le moment.', 'No child profiles registered yet.')}
              </p>
            ) : (
              children.map((ch) => (
                <div
                  key={ch.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs"
                >
                  <div className="space-y-0.5">
                    <div>
                      <strong className="text-sm">{ch.firstName}</strong> • {ch.classLevel} ·{' '}
                      {ch.system === 'anglophone' ? 'EN' : 'FR'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t('Parent UID :', 'Parent UID:')} <span className="font-mono">{ch.parentUid}</span>
                      {ch.parentWhatsapp ? ` • WhatsApp : ${ch.parentWhatsapp}` : ''}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      try {
                        await deleteChildProfile(ch.id);
                        setChildren((prev) => prev.filter((x) => x.id !== ch.id));
                        await audit('DELETE_CHILD_PROFILE', ch.firstName, `parent=${ch.parentUid}`);
                        setMsg(t('Profil enfant supprimé.', 'Child profile deleted.'));
                      } catch {
                        setMsg(t('Impossible de supprimer ce profil enfant.', 'Could not delete child profile.'));
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 font-bold"
                  >
                    {t('Supprimer', 'Delete')}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* VERIFICATIONS SIDE-BY-SIDE */}
      {tab === 'verifications' && (
        <div className="space-y-4">
          {verifs.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Aucun dossier de vérification.', 'No verification dossiers.')}</p>
          ) : (
            verifs.map((v) => (
              <div
                key={v.uid}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-base">{v.displayName}</strong>
                  <span className="text-xs font-bold uppercase text-violet-600">{v.status}</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <a href={v.idCardUrl || '#'} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-blue-600 font-semibold">
                    {t('Pièce d’identité', 'ID Card')}
                  </a>
                  <a href={v.diplomaUrl || '#'} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-blue-600 font-semibold">
                    {t('Diplôme', 'Diploma')}
                  </a>
                  <a href={v.selfieUrl || '#'} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-blue-600 font-semibold">
                    {t('Selfie / Photo', 'Selfie')}
                  </a>
                </div>
                <input
                  value={rejectReasons[v.uid] || ''}
                  onChange={(e) => setRejectReasons((prev) => ({ ...prev, [v.uid]: e.target.value }))}
                  placeholder={t('Motif si refus...', 'Reason if rejected...')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => handleReviewDoc(v, 'approved')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    {t('Valider & notifier WhatsApp', 'Approve & notify WA')}
                  </button>
                  <button
                    onClick={() => handleReviewDoc(v, 'rejected')}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    {t('Refuser & notifier WhatsApp', 'Reject & notify WA')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* CONCOURS CRUD */}
      {tab === 'concours' && (
        <div className="space-y-4">
          <form onSubmit={handleAddConcours} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <input
              required
              value={newConcoursName}
              onChange={(e) => setNewConcoursName(e.target.value)}
              placeholder={t('Nom du concours', 'Exam name')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              value={newConcoursCountry}
              onChange={(e) => setNewConcoursCountry(e.target.value)}
              placeholder={t('Pays', 'Country')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="date"
              value={newConcoursDate}
              onChange={(e) => setNewConcoursDate(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              {t('Ajouter', 'Add')}
            </button>
          </form>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {concours.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex justify-between gap-2 text-xs">
                <div>
                  <strong className="text-sm">{lang === 'en' ? c.nameEn : c.nameFr}</strong>
                  <div className="text-slate-500 mt-0.5">
                    {lang === 'en' ? c.countryEn : c.countryFr} • {formatVokamDate(c.examDateIso, lang)}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await deleteConcoursItem(c.id);
                      setConcours((prev) => prev.filter((x) => x.id !== c.id));
                    } catch {
                      setMsg(t('Impossible de supprimer ce concours.', 'Could not delete exam.'));
                    }
                  }}
                  className="text-rose-500 self-start"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FINANCE, DISPUTES & CSV */}
      {tab === 'finance' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={exportPaymentsCsv}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              {t('Exporter CSV', 'Export CSV')}
            </button>
          </div>
          {payments.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-sm">{p.label}</span>
                <span className="uppercase text-violet-600">{p.status}</span>
              </div>
              <div>
                {t('Bloqué :', 'Held:')} {formatFcfa(p.amountBlockedXaf, lang)} • {t('Libéré :', 'Released:')}{' '}
                {formatFcfa(p.amountReleasedXaf, lang)}
              </div>
              {p.disputeReason && <div className="text-rose-600">{p.disputeReason}</div>}
              {p.status === 'disputed' && (
                <div className="flex gap-2">
                  <button onClick={() => handleResolveDispute(p, 'release')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">
                    {t('Libérer au prof', 'Release to teacher')}
                  </button>
                  <button onClick={() => handleResolveDispute(p, 'refund')} className="px-3 py-1.5 rounded-lg bg-violet-600 text-white font-bold">
                    {t('Rembourser parent', 'Refund parent')}
                  </button>
                </div>
              )}
            </div>
          ))}

          {examAttempts.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="text-sm font-bold">{t('Tentatives d’examens (fraude)', 'Exam attempts (fraud check)')}</h3>
              {examAttempts.map((a) => (
                <div key={a.id} className="flex justify-between items-center text-xs py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>{a.studentName} — {a.trainingTitle} ({a.status})</span>
                  {a.status !== 'invalidated' && (
                    <button
                      onClick={async () => {
                        try {
                          const updated = { ...a, status: 'invalidated' as const };
                          await saveFinalExamAttempt(updated);
                          setExamAttempts((prev) => prev.map((x) => (x.id === a.id ? updated : x)));
                          await audit('INVALIDATE_EXAM', a.id, a.studentName);
                        } catch {
                          setMsg(t('Impossible d’annuler cette tentative.', 'Could not invalidate attempt.'));
                        }
                      }}
                      className="text-rose-600 font-bold"
                    >
                      {t('Annuler', 'Invalidate')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Aucun signalement.', 'No reports.')}</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2">
                <div className="flex justify-between font-bold">
                  <span>{r.targetType}: {r.targetId}</span>
                  <span className="uppercase text-amber-600">{r.status}</span>
                </div>
                <p>{r.reason}</p>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      try {
                        await updateVokamReport(r.id, 'warned', 'Avertissement envoyé');
                        setReports((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: 'warned' } : x)));
                      } catch {
                        setMsg(t('Impossible de mettre à jour ce signalement.', 'Could not update report.'));
                      }
                    }}
                    className="px-3 py-1 rounded-lg bg-amber-500 text-white font-bold"
                  >
                    {t('Avertir', 'Warn')}
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await updateVokamReport(r.id, 'resolved', 'Traité');
                        setReports((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: 'resolved' } : x)));
                      } catch {
                        setMsg(t('Impossible de clore ce signalement.', 'Could not resolve report.'));
                      }
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                  >
                    {t('Clore', 'Resolve')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* CERTIFICATES */}
      {tab === 'certs' && (
        <div className="space-y-3">
          <input
            value={certSearch}
            onChange={(e) => setCertSearch(e.target.value)}
            placeholder={t('Rechercher code ou nom...', 'Search code or name...')}
            className="w-full sm:w-80 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          {certs
            .filter(
              (c) =>
                !certSearch.trim() ||
                c.code.toLowerCase().includes(certSearch.toLowerCase()) ||
                c.studentName.toLowerCase().includes(certSearch.toLowerCase())
            )
            .map((c) => (
              <div key={c.code} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <strong className="font-mono text-sm">{c.code}</strong> — {c.studentName} ({c.trainingTitle})
                  <span className={`ml-2 font-bold ${c.status === 'valid' ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {c.status}
                  </span>
                </div>
                {c.status === 'valid' && (
                  <button
                    onClick={async () => {
                      try {
                        await revokeCertificate(c.code, 'Révoqué par l’admin');
                        setCerts((prev) => prev.map((x) => (x.code === c.code ? { ...x, status: 'revoked' } : x)));
                        await audit('REVOKE_CERT', c.code, c.studentName);
                      } catch {
                        setMsg(t('Impossible de révoquer ce certificat.', 'Could not revoke certificate.'));
                      }
                    }}
                    className="text-rose-600 font-bold"
                  >
                    {t('Révoquer', 'Revoke')}
                  </button>
                )}
              </div>
            ))}
        </div>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateAnnouncement} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div className="grid sm:grid-cols-3 gap-2">
              <input value={annTitleFr} onChange={(e) => setAnnTitleFr(e.target.value)} placeholder="Titre FR" className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
              <input value={annTitleEn} onChange={(e) => setAnnTitleEn(e.target.value)} placeholder="Title EN" className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
              <select value={annAudience} onChange={(e) => setAnnAudience(e.target.value as VokamAnnouncement['audience'])} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs">
                <option value="all">{t('Tous', 'All')}</option>
                <option value="teachers">{t('Professeurs', 'Teachers')}</option>
                <option value="students">{t('Élèves', 'Students')}</option>
                <option value="parents">{t('Parents', 'Parents')}</option>
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <textarea value={annBodyFr} onChange={(e) => setAnnBodyFr(e.target.value)} placeholder="Message FR" rows={2} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
              <textarea value={annBodyEn} onChange={(e) => setAnnBodyEn(e.target.value)} placeholder="Message EN" rows={2} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
              {t('Publier l’annonce', 'Publish announcement')}
            </button>
          </form>
          {announcements.map((a) => (
            <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex justify-between gap-2 text-xs">
              <div>
                <strong className="text-sm">{lang === 'en' ? a.titleEn : a.titleFr}</strong> ({a.audience})
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{lang === 'en' ? a.bodyEn : a.bodyFr}</p>
              </div>
              <button
                onClick={async () => {
                  try {
                    await deleteAnnouncement(a.id);
                    setAnnouncements((prev) => prev.filter((x) => x.id !== a.id));
                  } catch {
                    setMsg(t('Impossible de supprimer cette annonce.', 'Could not delete announcement.'));
                  }
                }}
                className="text-rose-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* WHATSAPP QUEUES MONITOR */}
      {tab === 'queues' && (
        <div className="space-y-3">
          {queues.map((q) => {
            const sentCount = q.recipients.filter((r) => r.status === 'sent').length;
            const overdue = isQueueOverdue24h(q);
            return (
              <div
                key={q.id}
                className={`rounded-xl border p-4 text-xs flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 ${
                  overdue ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <strong className="text-sm">{q.title}</strong> — {q.teacherName}
                  <div className="text-slate-500 mt-0.5">
                    {sentCount}/{q.recipients.length} {t('envoyés', 'sent')}
                    {overdue && (
                      <span className="ml-2 text-rose-600 font-bold">
                        ⚠ {t('En retard (> 24h)', 'Overdue (> 24h)')}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => onOpenQueue(q)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  {t('Ouvrir', 'Open')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* PLATFORM SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-sm">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-bold">{t('Nom affiché', 'Display name')}</span>
              <input value={settings.appName} onChange={(e) => setSettings({ ...settings, appName: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold">{t('Contact WhatsApp', 'WhatsApp contact')}</span>
              <input value={settings.contactWhatsapp} onChange={(e) => setSettings({ ...settings, contactWhatsapp: e.target.value })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold">{t('Commission (%)', 'Commission (%)')}</span>
              <input type="number" value={settings.commissionPercent} onChange={(e) => setSettings({ ...settings, commissionPercent: Number(e.target.value) || 0 })} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold">{t('Passerelle d’appels (optionnelle)', 'Call gateway URL (optional)')}</span>
              <input value={settings.callGatewayUrl} onChange={(e) => setSettings({ ...settings, callGatewayUrl: e.target.value })} placeholder="https://..." className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
              <p className="text-[11px] text-slate-500">
                {t(
                  'Laissé vide pour plus tard : le rappel téléphonique automatique sera un service payant.',
                  'Left empty for later: automatic phone callback will be a paid service.'
                )}
              </p>
            </label>
          </div>
          <div className="flex flex-wrap gap-5 text-xs font-semibold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.aiEnabled} onChange={(e) => setSettings({ ...settings, aiEnabled: e.target.checked })} />
              {t('Assistant IA activé', 'AI Assistant enabled')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-rose-600">
              <input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} />
              {t('Mode maintenance actif', 'Maintenance mode active')}
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input value={settings.maintenanceMessageFr} onChange={(e) => setSettings({ ...settings, maintenanceMessageFr: e.target.value })} placeholder="Message maintenance FR" className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
            <input value={settings.maintenanceMessageEn} onChange={(e) => setSettings({ ...settings, maintenanceMessageEn: e.target.value })} placeholder="Maintenance message EN" className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] font-bold text-sm transition-colors cursor-pointer">
            {t('Enregistrer les paramètres', 'Save settings')}
          </button>
        </form>
      )}

      {/* AUDIT LOGS */}
      {tab === 'logs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 text-xs">
          {logs.length === 0 ? (
            <p className="text-slate-500">{t('Aucune action enregistrée.', 'No logged actions yet.')}</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="flex flex-wrap justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
                <span>
                  <strong>{l.action}</strong> • {l.target} ({l.details})
                </span>
                <span className="text-slate-500">
                  {l.actorName} — {new Date(l.createdAtMs).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR')}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
