import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  Loader2,
  Lock,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import {
  EMPLOYMENT_STATUS_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  TEACHING_DOMAINS,
  saveStudentRegistration,
} from '../lib/registrationService';
import { uploadToCloudinary } from '../lib/cloudinaryService';
import {
  MOBILE_MONEY_NUMBER,
  fetchBillingPlans,
  fetchPayments,
  formatXaf,
  getTierLabel,
  submitPaymentTransaction,
} from '../lib/billingService';
import {
  DEFAULT_REGISTRATION_PLANS,
  REGISTRATION_PAID_TIERS,
  clampPlanQuantity,
  computePlanTotal,
  formatPlanDurationLabel,
  formatPlanUnitSuffix,
  getMaxQuantityForTier,
  resolveEffectivePlans,
  summarizeStudentPaymentState,
} from '../lib/billingPricing';
import { getCourseImageUrl, getReadableError } from '../lib/validation';
import { SasPayCheckoutButton } from './SasPayCheckoutButton';
import type {
  BillingPlan,
  Course,
  EmploymentStatus,
  MaritalStatus,
  PaymentMethod,
  PaymentTransaction,
  StudentRegistration,
} from '../types';

interface StudentRegistrationViewProps {
  userId: string;
  defaultDisplayName: string;
  userEmail: string;
  existingRegistration: StudentRegistration | null;
  availableCourses: Course[];
  enrolledCourseIds: string[];
  preselectedCourseId?: string | null;
  notice?: string | null;
  onSaved: (reg: StudentRegistration, nextEnrolledIds: string[]) => void;
  onGoToCourses: () => void;
  onSeedCourses?: () => Promise<void>;
}

export function StudentRegistrationView({
  userId,
  defaultDisplayName,
  userEmail,
  existingRegistration,
  availableCourses,
  enrolledCourseIds,
  preselectedCourseId,
  notice,
  onSaved,
  onGoToCourses,
}: StudentRegistrationViewProps) {
  const [fullName, setFullName] = useState(
    existingRegistration?.fullName || defaultDisplayName || ''
  );
  const [age, setAge] = useState<string>(
    existingRegistration?.age ? String(existingRegistration.age) : ''
  );
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>(
    existingRegistration?.maritalStatus || 'celibataire'
  );
  const [whatsapp, setWhatsapp] = useState(existingRegistration?.whatsapp || '');
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>(
    existingRegistration?.employmentStatus || 'etudiant'
  );
  const [jobTitle, setJobTitle] = useState(existingRegistration?.jobTitle || '');
  const [selectedDomains, setSelectedDomains] = useState<string[]>(
    existingRegistration?.selectedDomains?.length
      ? existingRegistration.selectedDomains
      : ['Intelligence Artificielle']
  );
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>(() => {
    const base = new Set(
      existingRegistration?.selectedCourseIds?.length
        ? existingRegistration.selectedCourseIds
        : enrolledCourseIds
    );
    if (preselectedCourseId) base.add(preselectedCourseId);
    return Array.from(base);
  });
  const [cniNumber, setCniNumber] = useState(existingRegistration?.cniNumber || '');
  const [cniPhotoUrl, setCniPhotoUrl] = useState(existingRegistration?.cniPhotoUrl || '');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(existingRegistration?.profilePhotoUrl || '');
  const [uploadingCni, setUploadingCni] = useState(false);
  const [cniProgress, setCniProgress] = useState(0);
  const [uploadingProfile, setUploadingProfile] = useState(false);
  const [profileProgress, setProfileProgress] = useState(0);

  const [plainPassword, setPlainPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Paid registration plan state
  const [availablePlans, setAvailablePlans] = useState<BillingPlan[]>(DEFAULT_REGISTRATION_PLANS);
  const [myPayments, setMyPayments] = useState<PaymentTransaction[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('plan-mensuel');
  const [planQuantity, setPlanQuantity] = useState<number>(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('saspay');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [showRenewForm, setShowRenewForm] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchBillingPlans(false).catch(() => []), fetchPayments(userId).catch(() => [])]).then(
      ([planList, paymentList]) => {
        if (!active) return;
        const resolved = resolveEffectivePlans(planList).filter((p) =>
          REGISTRATION_PAID_TIERS.includes(p.tier)
        );
        const list = resolved.length > 0 ? resolved : DEFAULT_REGISTRATION_PLANS;
        setAvailablePlans(list);
        setSelectedPlanId((prev) =>
          list.some((p) => p.id === prev) ? prev : (list.find((p) => p.tier === 'monthly') || list[0]).id
        );
        setMyPayments(paymentList);
      }
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const paymentSummary = summarizeStudentPaymentState(myPayments);
  const [wantsPaidPlan, setWantsPaidPlan] = useState<boolean>(false);
  const mustSubmitPayment = wantsPaidPlan || showRenewForm;
  const selectedPlan =
    availablePlans.find((p) => p.id === selectedPlanId) || availablePlans[0];
  const computedTotal = computePlanTotal({
    unitPriceXaf: selectedPlan.priceXaf,
    tier: selectedPlan.tier,
    quantity: planQuantity,
  });

  useEffect(() => {
    if (existingRegistration) {
      setFullName(existingRegistration.fullName || defaultDisplayName);
      setAge(String(existingRegistration.age || ''));
      setMaritalStatus(existingRegistration.maritalStatus || 'celibataire');
      setWhatsapp(existingRegistration.whatsapp || '');
      setEmploymentStatus(existingRegistration.employmentStatus || 'etudiant');
      setJobTitle(existingRegistration.jobTitle || '');
      setCniNumber(existingRegistration.cniNumber || '');
      setCniPhotoUrl(existingRegistration.cniPhotoUrl || '');
      setProfilePhotoUrl(existingRegistration.profilePhotoUrl || '');
      setSelectedDomains(existingRegistration.selectedDomains || []);
      const nextSet = new Set(
        existingRegistration.selectedCourseIds?.length
          ? existingRegistration.selectedCourseIds
          : enrolledCourseIds
      );
      if (preselectedCourseId) nextSet.add(preselectedCourseId);
      setSelectedCourseIds(Array.from(nextSet));
    } else if (preselectedCourseId) {
      setSelectedCourseIds((prev) =>
        prev.includes(preselectedCourseId) ? prev : [...prev, preselectedCourseId]
      );
    }
  }, [existingRegistration, enrolledCourseIds, preselectedCourseId, defaultDisplayName]);

  const handlePhotoUpload = async (
    file: File | undefined,
    target: 'cni' | 'profile'
  ) => {
    if (!file) return;
    setError(null);
    if (target === 'cni') {
      setUploadingCni(true);
      setCniProgress(0);
    } else {
      setUploadingProfile(true);
      setProfileProgress(0);
    }
    try {
      const res = await uploadToCloudinary(file, {
        folder: target === 'cni' ? 'vokam/cni' : 'vokam/avatars',
        allowVideo: false,
        onProgress: target === 'cni' ? setCniProgress : setProfileProgress,
      });
      if (target === 'cni') {
        setCniPhotoUrl(res.url);
      } else {
        setProfilePhotoUrl(res.url);
      }
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      if (target === 'cni') {
        setUploadingCni(false);
      } else {
        setUploadingProfile(false);
      }
    }
  };

  const toggleDomain = (domain: string) => {
    setSelectedDomains((prev) =>
      prev.includes(domain) ? prev.filter((d) => d !== domain) : [...prev, domain]
    );
  };

  const toggleCourse = (courseId: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedSuccess(false);

    if (plainPassword.trim().length > 0 && plainPassword !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    if (!existingRegistration?.hasPassword && plainPassword.trim().length < 6) {
      setError('Veuillez choisir un mot de passe d’au moins 6 caractères.');
      return;
    }

    if (mustSubmitPayment && paymentRef.trim().length < 3) {
      setError(
        `Pour activer cette offre payante (${formatXaf(computedTotal.amountXaf)} pour ${formatPlanDurationLabel(selectedPlan.tier, computedTotal.quantity)}), saisissez votre numéro Mobile Money ou référence de paiement, ou décochez l’offre pour finaliser gratuitement.`
      );
      return;
    }

    if (cniNumber.trim().length < 5) {
      setError('Veuillez saisir votre numéro de CNI (au moins 5 caractères) pour vérifier votre compte.');
      return;
    }

    if (!cniPhotoUrl.trim()) {
      setError('Veuillez envoyer la photo de votre CNI pour vérifier automatiquement votre identité.');
      return;
    }

    setSaving(true);
    try {
      const result = await saveStudentRegistration({
        uid: userId,
        fullName,
        age: Number(age),
        maritalStatus,
        whatsapp,
        employmentStatus,
        jobTitle,
        selectedDomains,
        selectedCourseIds,
        cniNumber: cniNumber.trim(),
        cniPhotoUrl: cniPhotoUrl.trim(),
        profilePhotoUrl: profilePhotoUrl.trim(),
        plainPassword,
        existingRegistration,
        availableCourses,
        previousEnrolledCourseIds: enrolledCourseIds,
      });

      if (mustSubmitPayment) {
        await submitPaymentTransaction({
          studentId: userId,
          studentName: fullName.trim() || defaultDisplayName,
          plan: selectedPlan,
          quantity: computedTotal.quantity,
          method: paymentMethod,
          phoneOrRef: paymentRef.trim(),
        });
        const refreshed = await fetchPayments(userId).catch(() => []);
        setMyPayments(refreshed);
        setPaymentRef('');
        setShowRenewForm(false);
      }

      setPlainPassword('');
      setConfirmPassword('');
      setSavedSuccess(true);
      onSaved(result.registration, result.enrolledCourseIds);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const publishedCourses = availableCourses.filter((c) => c.isPublished);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-300 mb-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Inscription Vokam · Vérification instantanée par CNI</span>
            </div>
            <h2 className="font-display text-2xl sm:text-[26px] font-semibold text-[#0C2340] dark:text-slate-100 leading-tight">
              {existingRegistration ? 'Mon dossier d’inscription' : 'Inscrivez-vous et vérifiez votre compte'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
              Aucune attente d’administrateur : ajoutez votre <strong>photo de profil</strong>, votre <strong>numéro de CNI</strong> et la <strong>photo de votre CNI</strong>. Vous pourrez ensuite parcourir les annonces et cours en cours, payer via SasPay et rejoindre les cours de votre choix.
            </p>
          </div>
          {existingRegistration && (
            <button
              type="button"
              onClick={onGoToCourses}
              className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Voir les cours ({enrolledCourseIds.length})
            </button>
          )}
        </div>

        {notice && (
          <div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            {notice}
          </div>
        )}

        {!notice && !existingRegistration && (
          <div
            role="status"
            className="mt-4 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/70 px-4 py-3 text-sm text-sky-950 dark:text-sky-100"
          >
            <p className="font-semibold">Vérification automatique à l’inscription</p>
            <p className="text-xs mt-0.5 leading-relaxed opacity-90">
              Renseignez vos informations, votre photo de profil, votre numéro et la photo de votre CNI. Le choix des cours est facultatif maintenant : vous pourrez rejoindre vos cours après avoir vu les annonces et cours en cours.
            </p>
          </div>
        )}

        {savedSuccess && (
          <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-emerald-900 dark:text-emerald-200">
            <span className="inline-flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Votre compte est vérifié et enregistré. Vous pouvez consulter les annonces et rejoindre vos cours.
            </span>
            <button
              type="button"
              onClick={onGoToCourses}
              className="text-xs font-semibold underline hover:no-underline cursor-pointer"
            >
              Découvrir les cours
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: personal info + password */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <User className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Informations personnelles
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nom complet *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex. Kouassi Jean-Marc"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Âge *
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Ex. 22"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Situation matrimoniale *
                </label>
                <select
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {MARITAL_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Numéro WhatsApp *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  minLength={6}
                  maxLength={25}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Ex. +225 07 00 00 00 00"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Visible uniquement par vous et l’administrateur Vokam.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                    Situation professionnelle *
                  </span>
                </label>
                <select
                  value={employmentStatus}
                  onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Métier / domaine (optionnel)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Ex. Technicien réseau, étudiant…"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {userEmail && (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                Compte connecté : <span className="font-medium text-slate-700 dark:text-slate-300">{userEmail}</span>
              </p>
            )}
          </div>

          {/* Identity verification card (Profile photo + CNI number + CNI photo) */}
          <div className="bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-100 dark:border-sky-900">
              <div className="flex items-center gap-2">
                <IdCard className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Vérification d’identité (CNI & Photo)
                </h3>
              </div>
              {existingRegistration?.identityVerified && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Vérifié
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Votre numéro et la photo de votre CNI restent strictement privés et servent à valider automatiquement votre compte sans attente d’un administrateur.
            </p>

            {/* Profile photo upload */}
            <div className="flex flex-wrap items-center gap-4">
              {profilePhotoUrl ? (
                <img
                  src={profilePhotoUrl}
                  alt="Votre photo de profil"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-sky-200 dark:border-sky-700 bg-sky-50"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-dashed border-sky-300 dark:border-sky-700 flex items-center justify-center text-sky-600 dark:text-sky-300">
                  <Camera className="w-6 h-6" />
                </div>
              )}
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Photo de profil
                </p>
                <label className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-300 dark:border-sky-700 hover:border-sky-500 text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer transition-colors">
                  {uploadingProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {uploadingProfile
                      ? `Envoi ${profileProgress}%…`
                      : profilePhotoUrl
                        ? 'Changer la photo'
                        : 'Envoyer ma photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingProfile}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handlePhotoUpload(f, 'profile');
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* CNI number */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Numéro de CNI *
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={60}
                value={cniNumber}
                onChange={(e) => setCniNumber(e.target.value)}
                placeholder="Ex. 1029384756"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-sky-600 focus:outline-none"
              />
            </div>

            {/* CNI photo upload */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Photo de votre CNI (recto) *
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors">
                  {uploadingCni ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {uploadingCni
                      ? `Envoi ${cniProgress}%…`
                      : cniPhotoUrl
                        ? 'Remplacer la photo CNI'
                        : 'Envoyer la photo CNI'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingCni}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handlePhotoUpload(f, 'cni');
                    }}
                    className="sr-only"
                  />
                </label>
                {cniPhotoUrl && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    Photo CNI prête
                  </span>
                )}
              </div>
              {cniPhotoUrl && (
                <div className="mt-2 rounded-xl overflow-hidden border border-sky-200 dark:border-sky-800 max-w-xs bg-white">
                  <img
                    src={cniPhotoUrl}
                    alt="Aperçu de la CNI"
                    referrerPolicy="no-referrer"
                    className="w-full h-32 object-cover"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Mot de passe personnel
                </h3>
              </div>
              {existingRegistration?.hasPassword && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Défini & chiffré
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Votre mot de passe est immédiatement chiffré (PBKDF2-SHA256) avant enregistrement : il n’est jamais conservé en clair.{' '}
              {existingRegistration?.hasPassword
                ? 'Laissez vide pour conserver votre mot de passe actuel.'
                : 'Minimum 6 caractères.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {existingRegistration?.hasPassword ? 'Nouveau mot de passe' : 'Mot de passe *'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!existingRegistration?.hasPassword}
                    minLength={existingRegistration?.hasPassword ? 0 : 6}
                    value={plainPassword}
                    onChange={(e) => setPlainPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirmer {existingRegistration?.hasPassword ? '(si modifié)' : '*'}
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={!existingRegistration?.hasPassword || plainPassword.length > 0}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right column: domains + course/lesson selection */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Domaines choisis
              </h3>
            </div>

            <div className="flex flex-wrap gap-2">
              {TEACHING_DOMAINS.map((domain) => {
                const active = selectedDomains.includes(domain);
                return (
                  <button
                    key={domain}
                    type="button"
                    onClick={() => toggleDomain(domain)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-sky-600 text-white border-blue-700'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    <span>{domain}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Cours (facultatif maintenant)
                </h3>
              </div>
              <span className="text-xs font-mono font-medium text-sky-600 dark:text-sky-300">
                {selectedCourseIds.length} choisi{selectedCourseIds.length > 1 ? 's' : ''}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Vous n’êtes pas obligé(e) de choisir un cours pour valider votre inscription : vous pourrez consulter les annonces et cours en cours, payer via SasPay et rejoindre les cours ensuite.
            </p>

            {publishedCourses.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 p-5 text-sm text-slate-600 dark:text-slate-400">
                Aucun cours n’est encore publié. Enregistrez déjà votre compte : dès qu’un cours sera en ligne, vous pourrez le rejoindre.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {publishedCourses.map((course) => {
                  const checked = selectedCourseIds.includes(course.id);
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => toggleCourse(course.id)}
                      className={`w-full text-left flex items-center gap-3.5 p-3 rounded-xl border transition-all ${
                        checked
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-800">
                        <ResilientImage
                          src={getCourseImageUrl(course.imageKey)}
                          alt={course.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-300">
                            {course.subject}
                          </span>
                          <span className="text-[11px] text-slate-400">·</span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {course.roomCode}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {course.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {course.level} · {course.teacherName}
                        </p>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                          checked
                            ? 'bg-blue-700 border-blue-700 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                        }`}
                      >
                        {checked && <Check className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Optional paid offers section */}
            <div className="pt-4 border-t border-sky-100 dark:border-sky-900 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                  <h3 className="font-display text-sm font-semibold text-[#0C2340] dark:text-slate-100">
                    Offres payantes (optionnel maintenant)
                  </h3>
                </div>
                {paymentSummary.state !== 'none' && !showRenewForm ? (
                  <button
                    type="button"
                    onClick={() => setShowRenewForm(true)}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    Renouveler / changer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setWantsPaidPlan((v) => !v);
                      setShowRenewForm(false);
                    }}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    {wantsPaidPlan ? 'Choisir plus tard (gratuit)' : 'Souscrire une offre'}
                  </button>
                )}
              </div>
              {!mustSubmitPayment && paymentSummary.state === 'none' && (
                <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/60 px-3.5 py-2.5 text-xs text-slate-700 dark:text-sky-100">
                  Finalisation <strong>gratuite</strong> ! Vous pourrez activer un pass <strong>1h (200 FCFA)</strong>, jour, semaine ou <strong>mois (4 000 FCFA)</strong> quand vous le souhaitez.
                </div>
              )}

              {paymentSummary.state === 'approved' && !showRenewForm && paymentSummary.latestPayment && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 space-y-0.5">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Inscription active — {paymentSummary.latestPayment.planName}
                  </p>
                  <p className="opacity-90">
                    Montant validé : {formatXaf(paymentSummary.latestPayment.amountXaf)}. Vous pouvez mettre à jour votre dossier et vos cours sans repayer.
                  </p>
                </div>
              )}

              {paymentSummary.state === 'pending' && !showRenewForm && paymentSummary.latestPayment && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                  <p className="font-semibold">
                    Paiement en attente de validation — {paymentSummary.latestPayment.planName}
                  </p>
                  <p className="opacity-90">
                    {formatXaf(paymentSummary.latestPayment.amountXaf)} · Réf : {paymentSummary.latestPayment.phoneOrRef}. Un administrateur activera votre accès après vérification.
                  </p>
                </div>
              )}

              {mustSubmitPayment && (
                <div className="space-y-3">
                  {paymentSummary.state === 'none' &&
                    paymentSummary.latestPayment?.status === 'rejected' && (
                      <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 p-3 text-xs text-rose-900 dark:text-rose-200">
                        <p className="font-semibold">
                          Dernier paiement refusé — {paymentSummary.latestPayment.planName}
                        </p>
                        <p className="opacity-90 mt-0.5">
                          {paymentSummary.latestPayment.adminNote ||
                            'Référence introuvable ou incomplète.'}{' '}
                          Veuillez soumettre une nouvelle référence valide ci-dessous.
                        </p>
                      </div>
                    )}
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Choisissez la durée d’accès souhaitée : <strong>1 heure à 200 FCFA</strong>, pass jour, pass semaine ou <strong>abonnement mensuel à 4 000 FCFA</strong>.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {availablePlans.map((plan) => {
                      const active = selectedPlan.id === plan.id;
                      const isMonthly = plan.tier === 'monthly';
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => {
                            setSelectedPlanId(plan.id);
                            setPlanQuantity(1);
                          }}
                          className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-blue-600/20'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-600 dark:text-sky-300">
                              {getTierLabel(plan.tier)}
                            </span>
                            {isMonthly && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Recommandé
                              </span>
                            )}
                          </div>
                          <p className="text-base font-bold font-display text-slate-900 dark:text-white mt-0.5 tabular-nums">
                            {formatXaf(plan.priceXaf)}
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 ml-1">
                              {formatPlanUnitSuffix(plan.tier)}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {plan.name}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quantity multiplier */}
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Durée : <strong>{formatPlanDurationLabel(selectedPlan.tier, computedTotal.quantity)}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={getMaxQuantityForTier(selectedPlan.tier)}
                        value={planQuantity}
                        onChange={(e) =>
                          setPlanQuantity(
                            clampPlanQuantity(selectedPlan.tier, Number(e.target.value))
                          )
                        }
                        aria-label="Durée"
                        className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-center tabular-nums text-slate-900 dark:text-white"
                      />
                      <span className="text-xs font-bold text-blue-700 dark:text-blue-300 tabular-nums whitespace-nowrap">
                        {formatXaf(computedTotal.amountXaf)}
                      </span>
                    </div>
                  </div>

                  {/* Payment method + reference */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'saspay', label: 'SasPay' },
                        { id: 'mtn_momo', label: 'MTN MoMo' },
                        { id: 'orange_money', label: 'Orange Money' },
                        { id: 'card', label: 'Carte' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                          paymentMethod === m.id
                            ? 'border-sky-600 bg-sky-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'saspay' ? (
                    <div className="space-y-2">
                      <SasPayCheckoutButton
                        amountXaf={computedTotal.amountXaf}
                        label={`Offre Vokam · ${selectedPlan?.name || 'Abonnement'}`}
                        customerName={fullName || defaultDisplayName}
                        customerEmail={userEmail}
                        customerPhone={whatsapp}
                        onReferenceReady={(ref) => setPaymentRef(ref)}
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 px-3 py-2 text-[11px] text-sky-900 dark:text-sky-200 flex items-start gap-2">
                      <Smartphone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Envoyez <strong>{formatXaf(computedTotal.amountXaf)}</strong> via {paymentMethod === 'mtn_momo' ? 'MTN MoMo' : paymentMethod === 'orange_money' ? 'Orange Money' : 'Carte'} au <strong>{MOBILE_MONEY_NUMBER}</strong> puis saisissez votre numéro ou référence ci-dessous.
                      </span>
                    </div>
                  )}

                  <input
                    type="text"
                    required={mustSubmitPayment}
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder={
                      paymentMethod === 'saspay'
                        ? 'Référence SasPay (auto-remplie après clic) *'
                        : 'Numéro Mobile Money ou ID de transaction *'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || uploadingCni || uploadingProfile}
              className="w-full mt-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? 'Enregistrement sécurisé…'
                : mustSubmitPayment
                  ? `Valider & payer via SasPay · ${formatXaf(computedTotal.amountXaf)}`
                  : existingRegistration
                    ? 'Mettre à jour mon compte vérifié'
                    : 'Valider et vérifier mon compte'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
