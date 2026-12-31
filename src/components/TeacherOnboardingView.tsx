import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  IdCard,
  KeyRound,
  Loader2,
  MessageCircle,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  completeTeacherOnboarding,
  normalizeInviteCode,
  validateTeacherInvite,
} from '../lib/teacherInviteService';
import { isCloudinaryConfigured, uploadToCloudinary } from '../lib/cloudinaryService';
import { getReadableError } from '../lib/validation';
import { useLanguage } from '../contexts/LanguageContext';
import { SasPayCheckoutButton } from './SasPayCheckoutButton';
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
  'Mathématiques',
  'Physique-Chimie',
  'Programmation',
  'Intelligence Artificielle',
  'Montage vidéo',
  'Cybersécurité',
  'Anglais',
  'Français',
];

const ADMIN_WHATSAPP_NUMBER = '237600000000';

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

  const [showInviteBox, setShowInviteBox] = useState(Boolean(initialInviteCode));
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
  const [cniNumber, setCniNumber] = useState(existingRecord?.cniNumber || '');
  const [cniPhotoUrl, setCniPhotoUrl] = useState(existingRecord?.cniPhotoUrl || '');
  const [uploadingCni, setUploadingCni] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    if (!existingRecord && initialInviteCode) {
      void verifyCode(initialInviteCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInviteCode, existingRecord]);

  const handleCniFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadNotice(null);
    setUploadingCni(true);
    setUploadProgress(0);
    try {
      const res = await uploadToCloudinary(file, {
        folder: 'vokam/cni',
        allowVideo: false,
        onProgress: setUploadProgress,
      });
      setCniPhotoUrl(res.url);
      setUploadNotice(
        isEn ? 'ID card photo uploaded securely.' : 'Photo de votre CNI enregistrée avec succès.'
      );
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setUploadingCni(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!invite && !existingRecord && cniNumber.trim().length < 5) {
      setError(
        isEn
          ? 'Please enter your national ID (CNI) number.'
          : 'Veuillez renseigner votre numéro de CNI pour vérifier votre compte enseignant.'
      );
      return;
    }

    if (!invite && !existingRecord && !cniPhotoUrl.trim()) {
      setError(
        isEn
          ? 'Please upload a photo of your national ID (CNI) for automatic verification.'
          : 'Veuillez envoyer la photo de votre CNI pour activer votre compte automatiquement.'
      );
      return;
    }

    setSaving(true);
    try {
      const record = await completeTeacherOnboarding({
        uid: userId,
        displayName,
        specialty,
        bio,
        whatsapp,
        cniNumber: cniNumber.trim(),
        cniPhotoUrl: cniPhotoUrl.trim(),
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

  const adminWaHref = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Bonjour Admin Vokam, je souhaite certifier mon compte enseignant (${displayName || 'Enseignant'}, CNI : ${cniNumber || 'en cours'}) — forfait annuel 2 000 FCFA.`
  )}`;

  const assignedSubject =
    existingRecord?.assignedSubject || invite?.assignedSubject || '';
  const assignedCourseTitle = invite?.assignedCourseTitle || '';

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in-up">
      <div className="pb-5 border-b border-sky-200 dark:border-sky-900 space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
          <GraduationCap className="w-4 h-4" />
          <span>{isEn ? 'Teacher Registration · Free' : 'Inscription Enseignant · Finalisation gratuite'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold font-display text-[#0C2340] dark:text-white tracking-tight">
          {existingRecord
            ? isEn
              ? 'Update your teacher profile'
              : 'Complétez votre profil enseignant'
            : isEn
              ? 'Join Vokam as a teacher'
              : 'Devenir enseignant sur Vokam'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isEn
            ? 'No admin approval wait! Provide your national ID (CNI) number and photo to verify your teacher account instantly and launch live video tutoring groups.'
            : 'Aucune attente de validation admin ! Ajoutez simplement votre numéro et la photo de votre CNI pour vérifier votre compte enseignant instantanément et lancer vos cours en visio.'}
        </p>
      </div>

      {/* Certification notice card (2 000 FCFA / year) */}
      <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
            <BadgeCheck className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0C2340] dark:text-white">
              {isEn ? 'Official Certification: 2,000 FCFA / year' : 'Certification enseignant : 2 000 FCFA / an'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isEn
                ? 'Registration is free. To get the verified badge and appear at the top of search results, contact the admin via WhatsApp.'
                : 'L’inscription est gratuite. Pour obtenir le badge certifié et renforcer la confiance des apprenants, contactez l’administrateur via WhatsApp.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SasPayCheckoutButton
            amountXaf={2000}
            label="Certification enseignant Vokam (1 an)"
            customerName={displayName || defaultDisplayName}
            buttonLabel={isEn ? 'Pay 2,000 FCFA (SasPay)' : 'Payer 2 000 FCFA (SasPay)'}
            compact
          />
          <a
            href={adminWaHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 whitespace-nowrap transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            {isEn ? 'Contact Admin' : 'Contacter l’admin'}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Optional Invite Code Collapsible */}
      {!existingRecord && (
        <section className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0E2038] p-4 sm:p-5 space-y-3">
          <button
            type="button"
            onClick={() => setShowInviteBox((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <KeyRound className="w-4 h-4" />
              {isEn
                ? 'I have an admin invitation code (optional)'
                : 'J’ai un code d’invitation administrateur (optionnel)'}
            </span>
            <span className="text-xs text-slate-500">{showInviteBox ? '−' : '+'}</span>
          </button>

          {showInviteBox && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="PROF-XXXXXX"
                  className="flex-1 min-h-[42px] rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-[#0B1B30] px-3.5 py-2 font-mono text-sm uppercase text-[#0C2340] dark:text-white"
                />
                <button
                  type="button"
                  disabled={validating || !codeInput.trim()}
                  onClick={() => void verifyCode(codeInput)}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  {validating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isEn ? 'Verify' : 'Vérifier'}</span>
                </button>
              </div>
              {codeError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
                  {codeError}
                </div>
              )}
              {invite && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {isEn ? 'Invitation verified' : 'Invitation valide'} ({invite.code})
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Teacher Profile & CNI Form (ALWAYS accessible!) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0E2038] p-5 sm:p-6 space-y-4"
      >
        {(assignedSubject || assignedCourseTitle) && (
          <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-300" />
            <div>
              <p className="font-semibold">
                {isEn ? 'Planned teaching assignment' : 'Affectation prévue'}
              </p>
              <p className="mt-0.5">
                {[assignedSubject, assignedCourseTitle].filter(Boolean).join(' — ')}
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
            {error}
          </div>
        )}

        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          {isEn ? 'Full name *' : 'Nom complet *'}
          <input
            required
            minLength={2}
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={isEn ? 'e.g., Prof. Marie Laurent' : 'Ex : Prof. Marie Laurent'}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 py-2 text-sm text-[#0C2340] dark:text-white"
          />
        </label>

        {/* CNI Verification Section */}
        <div className="rounded-xl bg-sky-50/70 dark:bg-[#0B1B30] border border-sky-200 dark:border-sky-800 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0C2340] dark:text-white">
            <IdCard className="w-4 h-4 text-sky-600 dark:text-sky-300" />
            <span>{isEn ? 'Identity verification (National ID / CNI)' : 'Vérification d’identité (CNI)'}</span>
          </div>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {isEn ? 'CNI / National ID number *' : 'Numéro de CNI *'}
            <input
              required={!invite && !existingRecord}
              minLength={invite || existingRecord ? 0 : 5}
              maxLength={60}
              value={cniNumber}
              onChange={(e) => setCniNumber(e.target.value)}
              placeholder={isEn ? 'e.g., 1029384756' : 'Ex : 1029384756'}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-[#0E2038] px-3.5 py-2 text-sm text-[#0C2340] dark:text-white font-mono"
            />
          </label>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {isEn ? 'Photo of your CNI (recto)' : 'Photo de votre CNI (recto)'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white dark:bg-[#0E2038] border border-sky-300 dark:border-sky-700 hover:border-sky-500 text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer transition-colors">
                {uploadingCni ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {uploadingCni
                    ? `${uploadProgress}%`
                    : cniPhotoUrl
                      ? isEn
                        ? 'Replace photo'
                        : 'Remplacer la photo'
                      : isEn
                        ? 'Upload CNI photo'
                        : 'Ajouter la photo CNI'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingCni}
                  onChange={(e) => void handleCniFileChange(e)}
                  className="sr-only"
                />
              </label>
              {!isCloudinaryConfigured() && (
                <span className="text-[11px] text-amber-700 dark:text-amber-300">
                  {isEn
                    ? 'Photo uploads require configuration by the administrator.'
                    : 'L’envoi de photo est momentanément indisponible sur cet environnement.'}
                </span>
              )}
            </div>
            {uploadNotice && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {uploadNotice}
              </p>
            )}
            {cniPhotoUrl && (
              <div className="mt-2 rounded-xl overflow-hidden border border-sky-200 dark:border-sky-800 max-w-xs bg-white">
                <img
                  src={cniPhotoUrl}
                  alt="Aperçu CNI"
                  className="w-full h-36 object-cover"
                />
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            {isEn ? 'Main specialty / subjects taught *' : 'Spécialité principale / matières enseignées *'}
            <input
              required
              minLength={2}
              maxLength={120}
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g., Mathematics, Physics, Python'
                  : 'Ex : Mathématiques, Physique, Programmation'
              }
              className="mt-1 w-full min-h-[44px] rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 py-2 text-sm text-[#0C2340] dark:text-white"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {SUBJECT_PRESETS.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSpecialty(sub)}
                className="px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-[#152D4A] text-[11px] font-medium text-[#0C2340] dark:text-sky-200 hover:border-sky-500 cursor-pointer"
              >
                {sub}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          {isEn ? 'Professional WhatsApp' : 'WhatsApp professionnel'}
          <input
            maxLength={30}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="+237 6XX XX XX XX"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 py-2 text-sm text-[#0C2340] dark:text-white"
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          {isEn ? 'Short teaching bio (optional)' : 'Présentation pédagogique (optionnel)'}
          <textarea
            rows={3}
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={
              isEn
                ? 'Share your experience, teaching approach, and goals with students.'
                : 'Présentez brièvement votre parcours, votre méthode et les cours que vous proposez.'
            }
            className="mt-1 w-full rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 py-2.5 text-sm text-[#0C2340] dark:text-white resize-none"
          />
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-sky-200 dark:border-sky-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-[#152D4A] cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Annuler'}
            </button>
          )}
          <button
            type="submit"
            disabled={saving || uploadingCni}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserCheck className="w-4 h-4" />
            )}
            <span>
              {saving
                ? isEn
                  ? 'Saving…'
                  : 'Enregistrement…'
                : isEn
                  ? 'Finalize free teacher registration'
                  : 'Finaliser mon inscription enseignant'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
