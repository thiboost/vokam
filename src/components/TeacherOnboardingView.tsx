import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  completeTeacherOnboarding,
  normalizeInviteCode,
  validateTeacherInvite,
} from '../lib/teacherInviteService';
import { getReadableError } from '../lib/validation';
import { useLanguage } from '../contexts/LanguageContext';
import type { TeacherInvite, TeacherRecord } from '../types';

interface TeacherOnboardingViewProps {
  userId: string;
  defaultDisplayName: string;
  initialInviteCode?: string;
  existingRecord?: TeacherRecord | null;
  onCompleted: (record: TeacherRecord) => void;
  onCancel?: () => void;
}

const SUBJECT_PRESETS = [
  'Intelligence Artificielle',
  'Programmation',
  'Montage vidéo',
  'Cybersécurité',
  'Pentesting éthique',
  'Design & Motion',
];

export function TeacherOnboardingView({
  userId,
  defaultDisplayName,
  initialInviteCode = '',
  existingRecord = null,
  onCompleted,
  onCancel,
}: TeacherOnboardingViewProps) {
  const { lang } = useLanguage();
  const isEn = lang === 'en';

  const [codeInput, setCodeInput] = useState(initialInviteCode);
  const [validating, setValidating] = useState(false);
  const [invite, setInvite] = useState<TeacherInvite | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(
    existingRecord?.displayName || defaultDisplayName || ''
  );
  const [specialty, setSpecialty] = useState(
    existingRecord?.specialty || existingRecord?.assignedSubject || ''
  );
  const [bio, setBio] = useState(existingRecord?.bio || '');
  const [whatsapp, setWhatsapp] = useState(existingRecord?.whatsapp || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requiresInviteCode = !existingRecord;

  const verifyCode = async (raw: string) => {
    const clean = normalizeInviteCode(raw);
    if (!clean) {
      setCodeError(
        isEn
          ? 'Enter your administrator invitation code.'
          : 'Saisissez votre code d’invitation administrateur.'
      );
      return;
    }
    setValidating(true);
    setCodeError(null);
    setError(null);
    try {
      const res = await validateTeacherInvite(clean);
      if (!res.valid || !res.invite) {
        setInvite(null);
        setCodeError(
          res.reason ||
            (isEn ? 'Invalid invitation code.' : 'Code d’invitation invalide.')
        );
        return;
      }
      setInvite(res.invite);
      if (res.invite.intendedName && !displayName.trim()) {
        setDisplayName(res.invite.intendedName);
      }
      if (res.invite.assignedSubject && !specialty.trim()) {
        setSpecialty(res.invite.assignedSubject);
      }
    } catch (err) {
      setInvite(null);
      setCodeError(getReadableError(err));
    } finally {
      setValidating(false);
    }
  };

  useEffect(() => {
    if (requiresInviteCode && initialInviteCode) {
      void verifyCode(initialInviteCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInviteCode, requiresInviteCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requiresInviteCode && !invite) {
      setCodeError(
        isEn
          ? 'Validate a valid administrator invitation code first.'
          : 'Validez d’abord un code d’invitation administrateur valide.'
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const record = await completeTeacherOnboarding({
        uid: userId,
        displayName,
        specialty,
        bio,
        whatsapp,
        invite,
        existingRecord,
      });
      onCompleted(record);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const assignedSubject =
    existingRecord?.assignedSubject || invite?.assignedSubject || '';
  const assignedCourseTitle = invite?.assignedCourseTitle || '';

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in-up">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
          <GraduationCap className="w-4 h-4" />
          <span>{isEn ? 'Teacher Onboarding' : 'Inscription Enseignant'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 dark:text-white tracking-tight">
          {existingRecord
            ? isEn
              ? 'Complete your teacher profile'
              : 'Complétez votre inscription enseignant'
            : isEn
              ? 'Join Vokam as a teacher'
              : 'Rejoindre Vokam comme enseignant'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {isEn
            ? 'Teachers are invited by the administrator via a code or invite link. Complete your profile to start teaching your assigned or newly planned classes.'
            : 'Les enseignants sont introduits par l’administrateur via un code ou un lien d’invitation. Complétez votre profil avant de commencer à enseigner une matière ou une classe planifiée.'}
        </p>
      </div>

      {/* Invite Code Step (when user isn't a teacher yet) */}
      {requiresInviteCode && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {isEn ? 'Administrator invitation code' : 'Code d’invitation administrateur'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Example: PROF-A7K2M9 (provided directly or inside your invitation link)'
                  : 'Exemple : PROF-A7K2M9 (fourni directement ou via votre lien d’invitation)'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="PROF-XXXXXX"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800 px-3.5 py-2 font-mono text-sm uppercase text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={validating || !codeInput.trim()}
              onClick={() => void verifyCode(codeInput)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-medium cursor-pointer transition-colors"
            >
              {validating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{isEn ? 'Verify code' : 'Vérifier le code'}</span>
            </button>
          </div>

          {codeError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300">
              {codeError}
            </div>
          )}

          {invite && (
            <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {isEn ? 'Valid invitation verified' : 'Invitation valide vérifiée'} ({invite.code})
              </p>
              {(assignedSubject || assignedCourseTitle) && (
                <p>
                  {isEn ? 'Pre-assigned by admin:' : 'Pré-attribué par l’admin :'}{' '}
                  <strong>
                    {[assignedSubject, assignedCourseTitle].filter(Boolean).join(' · ')}
                  </strong>
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Teacher Profile Form */}
      {(!requiresInviteCode || invite) && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
        >
          {(assignedSubject || assignedCourseTitle) && (
            <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/50 flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
              <div>
                <p className="font-semibold">
                  {isEn ? 'Planned teaching assignment' : 'Affectation prévue par l’administrateur'}
                </p>
                <p className="mt-0.5">
                  {[assignedSubject, assignedCourseTitle].filter(Boolean).join(' — ')}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-800 dark:text-red-300">
              {error}
            </div>
          )}

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {isEn ? 'Full name' : 'Nom complet'}
            <input
              required
              minLength={2}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={isEn ? 'e.g., Prof. Marie Laurent' : 'Ex : Prof. Marie Laurent'}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {isEn ? 'Main specialty / subjects taught' : 'Spécialité principale / matières enseignées'}
              <input
                required
                minLength={2}
                maxLength={120}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder={
                  isEn
                    ? 'e.g., Artificial Intelligence, Python, Video Editing'
                    : 'Ex : Intelligence Artificielle, Python, Montage vidéo'
                }
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SUBJECT_PRESETS.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSpecialty(sub)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-blue-500 cursor-pointer"
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {isEn ? 'Professional WhatsApp (optional)' : 'WhatsApp professionnel (optionnel)'}
            <input
              maxLength={30}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+237 6XX XX XX XX"
              className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {isEn ? 'Short teaching bio (optional)' : 'Courte présentation pédagogique (optionnel)'}
            <textarea
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={
                isEn
                  ? 'Share your experience, teaching approach, and goals with students.'
                  : 'Présentez brièvement votre parcours, votre méthode et vos objectifs pédagogiques.'
              }
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white resize-none"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {isEn ? 'Cancel' : 'Annuler'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? isEn
                    ? 'Activating…'
                    : 'Activation…'
                  : isEn
                    ? 'Complete registration & start teaching'
                    : 'Valider et commencer à enseigner'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
