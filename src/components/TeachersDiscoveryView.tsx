import React, { useEffect, useMemo, useState } from 'react';
import teachersImg from '../assets/images/vokam_teachers_1798350721099.jpg';
import {
  BadgeCheck,
  MapPin,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  CAMEROON_CITIES,
  formatFcfa,
} from '../lib/vokamConfig';
import {
  fetchTutorProfiles,
  submitTutorReview,
  submitVerificationDoc,
  upsertTutorProfile,
} from '../lib/vokamService';
import type { TutorProfile } from '../types/vokam';

interface TeachersDiscoveryViewProps {
  userId: string;
  userName: string;
  effectiveRole: 'teacher' | 'student';
}

export function TeachersDiscoveryView({
  userId,
  userName,
  effectiveRole,
}: TeachersDiscoveryViewProps) {
  const { lang, t } = useLanguage();
  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [maxPrice, setMaxPrice] = useState(10000);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Teacher self-profile form
  const [showEditor, setShowEditor] = useState(false);
  const [myCity, setMyCity] = useState('Yaoundé');
  const [myNeighborhood, setMyNeighborhood] = useState('');
  const [myRate, setMyRate] = useState(2500);
  const [mySubjects, setMySubjects] = useState('Mathématiques, Physique');
  const [myBio, setMyBio] = useState('');
  const [myPhone, setMyPhone] = useState('+237 6');
  const [idCardUrl, setIdCardUrl] = useState('');
  const [diplomaUrl, setDiplomaUrl] = useState('');

  // Quick rating modal
  const [ratingTarget, setRatingTarget] = useState<TutorProfile | null>(null);
  const [stars, setStars] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const loadTutors = async () => {
    try {
      const list = await fetchTutorProfiles();
      setTutors(list.filter((x) => !x.isSuspended));
    } catch {
      setNotice(
        t(
          'Impossible de charger la liste des enseignants pour le moment.',
          'Unable to load teachers right now.'
        )
      );
    }
  };

  useEffect(() => {
    void loadTutors();
  }, []);

  useEffect(() => {
    if (!ratingTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRatingTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ratingTarget]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tutors.filter((tu) => {
      if (verifiedOnly && !tu.isVerified) return false;
      if (cityFilter !== 'all' && tu.city !== cityFilter) return false;
      if (tu.hourlyRateXaf > maxPrice) return false;
      if (!q) return true;
      return (
        tu.displayName.toLowerCase().includes(q) ||
        tu.subjects.join(' ').toLowerCase().includes(q) ||
        tu.city.toLowerCase().includes(q)
      );
    });
  }, [tutors, search, cityFilter, maxPrice, verifiedOnly]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const existing = tutors.find((x) => x.uid === userId);
      await upsertTutorProfile({
        uid: userId,
        displayName: userName,
        photoUrl: '',
        pillars: ['tutoring', 'training', 'concours'],
        subjects: mySubjects.split(',').map((s) => s.trim()).filter(Boolean),
        classesOrLevels: ['3e', 'Terminale', 'Débutant'],
        systems: ['francophone', 'anglophone'],
        languages: [lang],
        hourlyRateXaf: myRate,
        city: myCity,
        neighborhood: myNeighborhood,
        equipment: ['phone', 'computer'],
        groupAllowed: true,
        bio: myBio,
        whatsapp: myPhone,
        avgRating: existing?.avgRating || 0,
        reviewCount: existing?.reviewCount || 0,
        isVerified: existing?.isVerified || false,
        verificationStatus: existing?.verificationStatus || 'unsubmitted',
      });

      if (idCardUrl.trim() || diplomaUrl.trim()) {
        await submitVerificationDoc({
          uid: userId,
          displayName: userName,
          idCardUrl: idCardUrl.trim(),
          diplomaUrl: diplomaUrl.trim(),
          selfieUrl: '',
          note: 'Soumis depuis le profil enseignant',
        });
      }

      setShowEditor(false);
      setNotice(t('Profil enregistré. Documents transmis uniquement à l’admin.', 'Profile saved. Documents sent privately to admin only.'));
      await loadTutors();
    } catch {
      setNotice(
        t('Impossible d’enregistrer votre profil pour le moment.', 'Could not save your profile right now.')
      );
    }
  };

  const handleSendReview = async () => {
    if (!ratingTarget) return;
    try {
      await submitTutorReview({
        teacherId: ratingTarget.uid,
        authorId: userId,
        authorName: userName,
        stars,
        comment: reviewText.trim(),
      });
      setRatingTarget(null);
      setReviewText('');
      setNotice(t('Merci pour votre avis !', 'Thank you for your review!'));
      await loadTutors();
    } catch {
      setNotice(
        t('Impossible d’envoyer votre avis pour le moment.', 'Could not submit your review right now.')
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl overflow-hidden border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
            {t('Profils & Confiance', 'Profiles & Trust')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            {t('Trouver un enseignant vérifié', 'Find a verified teacher')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            {t(
              'Des enseignants identifiés et validés en privé par l’équipe Vokam pour accompagner chaque élève en toute confiance.',
              'Identified teachers privately vetted by the Vokam team to support every learner with confidence.'
            )}
          </p>
          {effectiveRole === 'teacher' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowEditor((v) => !v)}
                className="h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {t('Mon profil & Vérification', 'My profile & Verification')}
              </button>
            </div>
          )}
        </div>
        <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[190px] bg-slate-900">
          <img
            src={teachersImg}
            alt={t('Enseignant vérifié Vokam', 'Verified Vokam teacher')}
            className="w-full h-full object-cover object-top"
          />
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {showEditor && (
        <form onSubmit={(e) => void handleSaveProfile(e)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select value={myCity} onChange={(e) => setMyCity(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm">
              {CAMEROON_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input value={myNeighborhood} onChange={(e) => setMyNeighborhood(e.target.value)} placeholder={t('Quartier', 'Neighborhood')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
            <input type="number" min={500} step={250} value={myRate} onChange={(e) => setMyRate(Number(e.target.value))} placeholder="FCFA / h" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
            <input value={mySubjects} onChange={(e) => setMySubjects(e.target.value)} placeholder={t('Matières (séparées par virgule)', 'Subjects (comma-separated)')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
            <input value={myPhone} onChange={(e) => setMyPhone(e.target.value)} placeholder="+237 6XX XX XX XX" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm font-mono" />
          </div>
          <textarea rows={2} value={myBio} onChange={(e) => setMyBio(e.target.value)} placeholder={t('Présentation courte…', 'Short bio…')} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
          <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 space-y-2">
            <p className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              {t('Documents de vérification (privés — visibles uniquement par l’admin)', 'Verification documents (private — admin only)')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={idCardUrl} onChange={(e) => setIdCardUrl(e.target.value)} placeholder={t('Lien pièce d’identité (https://...)', 'ID document link (https://...)')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-xs" />
              <input value={diplomaUrl} onChange={(e) => setDiplomaUrl(e.target.value)} placeholder={t('Lien diplôme (https://...)', 'Diploma link (https://...)')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-xs" />
            </div>
          </div>
          <button type="submit" className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold cursor-pointer">
            {t('Enregistrer', 'Save')}
          </button>
        </form>
      )}

      {/* Search & Filters */}
      <div className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Matière, nom, ville…', 'Subject, name, city…')}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] text-sm text-slate-900 dark:text-white"
          />
        </div>
        <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] px-3 py-2.5 text-sm text-slate-900 dark:text-white">
          <option value="all">{t('Toutes les villes', 'All cities')}</option>
          {CAMEROON_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
          <span className="whitespace-nowrap">{t('Max', 'Max')}: {formatFcfa(maxPrice, lang)}/h</span>
          <input type="range" min={1000} max={15000} step={500} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="flex-1 accent-blue-700 dark:accent-violet-500" />
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="accent-blue-700 dark:accent-violet-500" />
          {t('Vérifiés uniquement', 'Verified only')}
        </label>
      </div>

      {/* Results */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('Aucun profil enseignant trouvé.', 'No tutor profiles found.')}
          </div>
        ) : (
          filtered.map((tu) => (
            <div key={tu.uid} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-5 flex flex-col justify-between gap-4 vokam-card-lift">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span className="truncate">{tu.displayName}</span>
                      {tu.isVerified && <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{tu.city}{tu.neighborhood ? ` · ${tu.neighborhood}` : ''}</span>
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                    <Star className="w-3.5 h-3.5 fill-amber-500" />
                    {tu.avgRating || '—'}
                  </span>
                </div>
                <p className="text-xs text-violet-700 dark:text-violet-400 font-medium">
                  {tu.subjects.join(' · ')}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">{tu.bio}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#E3E6F0] dark:border-[#222B45]">
                <span className="text-sm font-display font-extrabold text-blue-700 dark:text-violet-300 tabular-nums">
                  {formatFcfa(tu.hourlyRateXaf, lang)}/h
                </span>
                <button
                  type="button"
                  onClick={() => setRatingTarget(tu)}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-violet-400 cursor-pointer"
                >
                  {t('Noter (1–5★)', 'Rate (1–5★)')}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {ratingTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRatingTarget(null);
          }}
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold">{t('Noter', 'Rate')} {ratingTarget.displayName}</h3>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStars(n)}
                  className="p-1 cursor-pointer"
                >
                  <Star className={`w-7 h-7 ${n <= stars ? 'text-amber-500 fill-amber-500' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
            <textarea rows={2} value={reviewText} onChange={(e) => setReviewText(e.target.value)} placeholder={t('Votre avis…', 'Your review…')} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRatingTarget(null)} className="px-3 py-2 text-xs font-medium cursor-pointer">{t('Annuler', 'Cancel')}</button>
              <button type="button" onClick={() => void handleSendReview()} className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold cursor-pointer">{t('Publier', 'Submit')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
