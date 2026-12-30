import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  CheckCircle2,
  GitMerge,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Unlock,
  User as UserIcon,
  UserCog,
} from 'lucide-react';
import type { Course, UserRole, UserSecurityPattern } from '../types';
import { useTheme } from '../lib/ThemeContext';
import { PatternLockPad } from './PatternLockPad';
import { LocationShareCard } from './LocationShareCard';
import {
  clearPatternUnlockedInSession,
  markPatternUnlockedInSession,
  saveMySecurityPattern,
  setPatternEnabled,
} from '../lib/securityPatternService';
import { updateCourseSettings } from '../lib/classroomService';
import {
  clearLocalConversationsForUser,
  countLocalConversationsForUser,
} from '../lib/localChatStore';
import { isCloudinaryConfigured, uploadToCloudinary } from '../lib/cloudinaryService';

interface SettingsViewProps {
  userId: string;
  userEmail: string;
  displayName: string;
  effectiveRole: UserRole;
  accountRole?: UserRole;
  isAdmin: boolean;
  securityPattern: UserSecurityPattern | null;
  onSecurityPatternChange: (next: UserSecurityPattern) => void;
  courses: Course[];
  onRefreshCourses: () => Promise<void>;
  onSignOut: () => void;
  onSwitchAccount?: () => void;
  rememberSession?: boolean;
  onToggleRememberSession?: (value: boolean) => void;
  onOpenTeacherInvite?: () => void;
  photoUrl?: string | null;
  onUpdatePhotoUrl?: (nextUrl: string) => Promise<void>;
}

export function getLocalAiHistoryKey(userId: string): string {
  return `vokam_ai_history_${userId || 'anon'}`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  userId,
  userEmail,
  displayName,
  effectiveRole,
  accountRole,
  isAdmin,
  securityPattern,
  onSecurityPatternChange,
  courses,
  onRefreshCourses,
  onSignOut,
  onSwitchAccount,
  rememberSession = false,
  onToggleRememberSession,
  onOpenTeacherInvite,
  photoUrl = null,
  onUpdatePhotoUrl,
}) => {
  const { theme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(0);
  const [photoFeedback, setPhotoFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [showPatternSetup, setShowPatternSetup] = useState(false);
  const [setupStage, setSetupStage] = useState<'draw' | 'confirm'>('draw');
  const [draftPattern, setDraftPattern] = useState<number[]>([]);
  const [patternError, setPatternError] = useState<string | null>(null);
  const [patternBusy, setPatternBusy] = useState(false);
  const [patternSuccess, setPatternSuccess] = useState<string | null>(null);

  const [aiCount, setAiCount] = useState(0);
  const [discussionCount, setDiscussionCount] = useState(0);
  const [aiCleared, setAiCleared] = useState(false);
  const [confirmClearAi, setConfirmClearAi] = useState(false);

  const [savingCourseId, setSavingCourseId] = useState<string | null>(null);
  const [courseMsg, setCourseMsg] = useState<string | null>(null);

  const canManageClasses = effectiveRole === 'teacher';
  const manageableCourses = isAdmin && effectiveRole === 'teacher'
    ? courses
    : courses.filter((c) => c.teacherId === userId);

  useEffect(() => {
    const counts = countLocalConversationsForUser(userId);
    setAiCount(counts.aiMessages);
    setDiscussionCount(counts.discussionMessages);
  }, [userId, aiCleared]);

  const handleSetupPatternStep = async (pattern: number[]) => {
    setPatternError(null);
    setPatternSuccess(null);
    if (setupStage === 'draw') {
      setDraftPattern(pattern);
      setSetupStage('confirm');
      return;
    }

    const same =
      draftPattern.length === pattern.length &&
      draftPattern.every((v, i) => v === pattern[i]);
    if (!same) {
      setPatternError('Les deux schémas ne correspondent pas. Recommencez.');
      setSetupStage('draw');
      setDraftPattern([]);
      return;
    }

    setPatternBusy(true);
    try {
      const saved = await saveMySecurityPattern({ uid: userId, pattern, enabled: true });
      markPatternUnlockedInSession(userId);
      onSecurityPatternChange(saved);
      setShowPatternSetup(false);
      setSetupStage('draw');
      setDraftPattern([]);
      setPatternSuccess('Schéma de sécurité enregistré et activé (chiffré PBKDF2-SHA256).');
    } catch {
      setPatternError("Impossible d'enregistrer le schéma. Vérifiez votre connexion.");
    } finally {
      setPatternBusy(false);
    }
  };

  const handleTogglePatternEnabled = async () => {
    if (!securityPattern?.patternHash) {
      setShowPatternSetup(true);
      setSetupStage('draw');
      setDraftPattern([]);
      return;
    }
    setPatternBusy(true);
    setPatternError(null);
    setPatternSuccess(null);
    const nextEnabled = !securityPattern.patternEnabled;
    try {
      await setPatternEnabled(userId, nextEnabled);
      if (!nextEnabled) {
        clearPatternUnlockedInSession(userId);
      } else {
        markPatternUnlockedInSession(userId);
      }
      onSecurityPatternChange({ ...securityPattern, patternEnabled: nextEnabled });
      setPatternSuccess(
        nextEnabled ? 'Verrouillage par schéma activé.' : 'Verrouillage par schéma désactivé.'
      );
    } catch {
      setPatternError('Impossible de modifier le verrouillage pour le moment.');
    } finally {
      setPatternBusy(false);
    }
  };

  const handleClearAiHistory = () => {
    clearLocalConversationsForUser(userId);
    setAiCount(0);
    setDiscussionCount(0);
    setConfirmClearAi(false);
    setAiCleared(true);
    setTimeout(() => setAiCleared(false), 3000);
  };

  const handleUpdateCourse = async (
    courseId: string,
    patch: Partial<Pick<Course, 'aiAutoReplyEnabled' | 'isCommonCore' | 'commonCoreGroup' | 'sharedRoomCode'>>
  ) => {
    setSavingCourseId(courseId);
    setCourseMsg(null);
    try {
      await updateCourseSettings(courseId, patch);
      await onRefreshCourses();
      setCourseMsg('Paramètre de la classe mis à jour.');
    } catch {
      setCourseMsg('Erreur lors de la mise à jour de la classe.');
    } finally {
      setSavingCourseId(null);
    }
  };

  const handleProfilePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdatePhotoUrl) return;
    if (!isCloudinaryConfigured()) {
      setPhotoFeedback({
        tone: 'err',
        text: "L'envoi de photo n'est pas encore activé pour le moment.",
      });
      return;
    }
    setPhotoBusy(true);
    setPhotoProgress(0);
    setPhotoFeedback(null);
    try {
      const uploaded = await uploadToCloudinary(file, {
        folder: 'vokam/avatars',
        allowVideo: false,
        onProgress: (pct) => setPhotoProgress(pct),
      });
      await onUpdatePhotoUrl(uploaded.url);
      setPhotoFeedback({ tone: 'ok', text: 'Photo de profil mise à jour.' });
    } catch (err) {
      setPhotoFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : "Impossible d'envoyer la photo.",
      });
    } finally {
      setPhotoBusy(false);
      setPhotoProgress(0);
    }
  };

  const roleLabel = isAdmin
    ? 'Administrateur'
    : effectiveRole === 'teacher'
      ? 'Enseignant'
      : 'Étudiant';

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Paramètres</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Personnalisez votre sécurité, l&apos;affichage, vos conversations Assistant IA Vokam et vos classes.
        </p>
      </div>

      {/* Apparence */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Apparence</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Mode actuel : <strong className="text-slate-700 dark:text-slate-200">{theme === 'dark' ? 'Sombre' : 'Clair'}</strong> — changeable à tout moment depuis le bouton dédié dans la barre latérale (ou l&apos;en-tête mobile).
            </p>
          </div>
        </div>
      </section>

      {/* Sécurité par schéma */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              {securityPattern?.patternEnabled ? (
                <Lock className="w-5 h-5" />
              ) : (
                <Unlock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Authentification par dessin (schéma 3×3)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Ajoutez un verrouillage par correspondance de dessin en complément de votre connexion sécurisée Google. Le schéma est haché (jamais stocké en clair).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {securityPattern?.patternHash && (
              <button
                type="button"
                disabled={patternBusy}
                onClick={handleTogglePatternEnabled}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  securityPattern.patternEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {securityPattern.patternEnabled ? 'Activé' : 'Désactivé'}
              </button>
            )}
            <button
              type="button"
              disabled={patternBusy}
              onClick={() => {
                setShowPatternSetup((v) => !v);
                setSetupStage('draw');
                setDraftPattern([]);
                setPatternError(null);
                setPatternSuccess(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-sky-600 text-white text-xs font-medium cursor-pointer transition-colors"
            >
              {securityPattern?.patternHash ? 'Modifier le schéma' : 'Configurer un schéma'}
            </button>
          </div>
        </div>

        {patternSuccess && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{patternSuccess}</span>
          </div>
        )}

        {showPatternSetup && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <PatternLockPad
              mode="setup"
              disabled={patternBusy}
              error={patternError}
              title={
                setupStage === 'draw'
                  ? '1. Dessinez votre nouveau schéma'
                  : '2. Redessinez pour confirmer'
              }
              subtitle={
                setupStage === 'draw'
                  ? 'Reliez au moins 4 points sur la grille.'
                  : 'Vérifiez que le tracé est identique au précédent.'
              }
              submitLabel={setupStage === 'draw' ? 'Continuer' : 'Enregistrer et activer'}
              onComplete={handleSetupPatternStep}
            />
          </div>
        )}
      </section>

      {/* Historique local Assistant IA & discussions */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-sky-300">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Conversations IA &amp; discussions locales
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Stockées uniquement sur cet appareil : {aiCount} message{aiCount > 1 ? 's' : ''} IA · {discussionCount} message{discussionCount > 1 ? 's' : ''} de discussion.
            </p>
            {aiCleared && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                Historique local effacé avec succès.
              </p>
            )}
          </div>
        </div>

        {confirmClearAi ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmClearAi(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleClearAiHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Confirmer la suppression
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearAi(true)}
            disabled={aiCount === 0 && discussionCount === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 text-xs font-medium cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Effacer l&apos;historique local
          </button>
        )}
      </section>

      {/* Paramètres des classes (Enseignant / Admin) */}
      {canManageClasses && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <GitMerge className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Automatisation Assistant IA Vokam &amp; Tronc commun
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Activez les réponses automatiques de Assistant IA Vokam dans les discussions et regroupez des classes en tronc commun.
              </p>
            </div>
          </div>

          {courseMsg && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{courseMsg}</p>
          )}

          {manageableCourses.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Aucune classe à configurer pour le moment.
            </p>
          ) : (
            <div className="space-y-3">
              {manageableCourses.map((course) => {
                const busy = savingCourseId === course.id;
                return (
                  <div
                    key={course.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {course.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {course.subject} · {course.roomCode}
                        {course.isCommonCore && course.commonCoreGroup
                          ? ` · ${course.commonCoreGroup}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleUpdateCourse(course.id, {
                            aiAutoReplyEnabled: !course.aiAutoReplyEnabled,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          course.aiAutoReplyEnabled
                            ? 'border-violet-300 bg-violet-100 text-violet-800 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-200'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <Bot className="w-3.5 h-3.5" />
                        IA auto : {course.aiAutoReplyEnabled ? 'Oui' : 'Non'}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleUpdateCourse(course.id, {
                            isCommonCore: !course.isCommonCore,
                            commonCoreGroup: !course.isCommonCore
                              ? course.commonCoreGroup || 'Tronc commun'
                              : '',
                            sharedRoomCode: !course.isCommonCore
                              ? course.sharedRoomCode || 'TC-GLOBAL'
                              : '',
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          course.isCommonCore
                            ? 'border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        Tronc commun : {course.isCommonCore ? 'Oui' : 'Non'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Localisation utilisateur (opt-in) */}
      <LocationShareCard
        userId={userId}
        displayName={displayName}
        accountRole={accountRole ?? effectiveRole}
      />

      {/* Compte & sécurité des clés */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              {photoUrl && photoUrl.startsWith('https://') ? (
                <img
                  src={photoUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover border border-sky-200 dark:border-sky-800"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center border border-sky-200 dark:border-sky-800">
                  <UserIcon className="w-6 h-6" />
                </div>
              )}
              {onUpdatePhotoUrl && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleProfilePhotoSelect(e)}
                  />
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    title="Changer la photo de profil"
                    aria-label="Changer la photo de profil"
                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white flex items-center justify-center shadow border-2 border-white dark:border-slate-900 cursor-pointer disabled:opacity-60"
                  >
                    {photoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  </button>
                </>
              )}
            </div>
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {displayName}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {userEmail} · <span className="font-medium text-slate-700 dark:text-slate-200">{roleLabel}</span>
              </p>
              {photoBusy && (
                <p className="text-[11px] text-sky-600 dark:text-sky-300 font-medium">
                  Envoi en cours… {photoProgress}%
                </p>
              )}
              {photoFeedback && (
                <p
                  className={`text-[11px] font-medium ${
                    photoFeedback.tone === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {photoFeedback.text}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSwitchAccount && (
              <button
                type="button"
                onClick={onSwitchAccount}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <UserCog className="w-4 h-4" />
                Changer de compte
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Se déconnecter
            </button>
          </div>
        </div>

        {onToggleRememberSession && (
          <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-3 cursor-pointer select-none">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                Rester connecté automatiquement sur cet appareil
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                Activé par défaut : actualiser la page ou rouvrir l&apos;onglet garde votre session ouverte jusqu&apos;à ce que vous cliquiez sur « Se déconnecter ».
              </p>
            </div>
            <input
              type="checkbox"
              checked={rememberSession}
              onChange={(e) => onToggleRememberSession(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-blue-700 dark:accent-violet-500 cursor-pointer shrink-0"
            />
          </label>
        )}

        <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900 px-3.5 py-3 text-xs text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-semibold">Clés API protégées :</span> vos clés privées restent exclusivement côté serveur et ne sont jamais exposées dans votre navigateur ni dans la base de données.
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-3.5 py-3 text-xs text-slate-600 dark:text-slate-300">
          <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Connexion principale assurée par <span className="font-semibold">Firebase Authentication (Google)</span> avec isolation stricte des données privées par compte utilisateur. Les fenêtres pop-up de connexion sont autorisées par le serveur.
          </p>
        </div>

        {onOpenTeacherInvite && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900 px-3.5 py-3">
            <div className="text-xs text-blue-900 dark:text-blue-200">
              <p className="font-semibold">Vous avez un code d’invitation enseignant ?</p>
              <p className="opacity-85">Activez votre compte enseignant pour planifier et animer des cours.</p>
            </div>
            <button
              type="button"
              onClick={onOpenTeacherInvite}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Saisir mon code
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
