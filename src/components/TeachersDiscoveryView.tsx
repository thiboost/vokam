import React, { useEffect, useMemo, useState } from 'react';
import teachersImg from '../assets/images/vokam_teachers_1798350721099.jpg';
import {
  BadgeCheck,
  BookOpen,
  Heart,
  Loader2,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { PublicProfileModal, type PublicProfileData } from './PublicProfileModal';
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
import {
  deleteTutorReview,
  fetchSocialSnapshot,
  toggleFollowUser,
  toggleLikeUser,
} from '../lib/socialService';
import { uploadToCloudinary } from '../lib/cloudinaryService';
import {
  computeSocialStats,
  sanitizeCommentText,
  sortCommentsNewest,
} from '../lib/socialLogic';
import { getInitials, getReadableError } from '../lib/validation';
import type { Course } from '../types';
import type {
  SocialProfileSummary,
  TutorProfile,
  TutorReview,
  UserFollow,
  UserLike,
} from '../types/vokam';

interface TeachersDiscoveryViewProps {
  userId: string;
  userName: string;
  effectiveRole: 'teacher' | 'student';
  isAdmin?: boolean;
  courses?: Course[];
  enrolledCourseIds?: string[];
  onJoinCourse?: (courseId: string) => void;
}

export function TeachersDiscoveryView({
  userId,
  userName,
  effectiveRole,
  isAdmin = false,
  courses = [],
  enrolledCourseIds = [],
  onJoinCourse,
}: TeachersDiscoveryViewProps) {
  const { lang, t } = useLanguage();
  const [directoryTab, setDirectoryTab] = useState<'all' | 'teachers' | 'students'>('all');
  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [directory, setDirectory] = useState<SocialProfileSummary[]>([]);
  const [follows, setFollows] = useState<UserFollow[]>([]);
  const [likes, setLikes] = useState<UserLike[]>([]);
  const [reviews, setReviews] = useState<TutorReview[]>([]);
  const [expandedCommentsUid, setExpandedCommentsUid] = useState<string | null>(null);
  const [busySocialKey, setBusySocialKey] = useState<string | null>(null);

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
  const [uploadingDoc, setUploadingDoc] = useState<'id' | 'diploma' | null>(null);
  const [docProgress, setDocProgress] = useState(0);

  // Quick rating & comment modal
  const [ratingTarget, setRatingTarget] = useState<TutorProfile | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [stars, setStars] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const loadAll = async () => {
    try {
      const [tutorList, social] = await Promise.all([
        fetchTutorProfiles(),
        fetchSocialSnapshot(),
      ]);
      setTutors(tutorList.filter((x) => !x.isSuspended));
      setFollows(social.follows);
      setLikes(social.likes);
      setReviews(social.reviews);
      setDirectory(social.directory);
    } catch {
      setNotice(
        t(
          'Impossible de charger la communauté pour le moment.',
          'Unable to load the community directory right now.'
        )
      );
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!ratingTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRatingTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ratingTarget]);

  const myStats = useMemo(
    () =>
      computeSocialStats({
        targetUid: userId,
        viewerUid: userId,
        follows,
        likes,
      }),
    [userId, follows, likes]
  );

  const filteredTeachers = useMemo(() => {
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

  const studentMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tutorIds = new Set(tutors.map((tu) => tu.uid));
    return directory.filter((member) => {
      if (member.role !== 'student') return false;
      if (tutorIds.has(member.uid)) return false;
      if (!q) return true;
      return member.displayName.toLowerCase().includes(q);
    });
  }, [directory, tutors, search]);

  const publishedCoursesById = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of courses) {
      if (c.isPublished) map.set(c.id, c);
    }
    return map;
  }, [courses]);

  const userMetaByUid = useMemo(() => {
    const map = new Map<
      string,
      { photoUrl?: string; bio?: string; identityVerified?: boolean; publicCourseIds?: string[] }
    >();
    for (const member of directory) {
      map.set(member.uid, {
        photoUrl: member.photoUrl,
        bio: member.bio,
        identityVerified: member.identityVerified,
        publicCourseIds: member.publicCourseIds,
      });
    }
    return map;
  }, [directory]);

  const getTeacherCourses = (teacherUid: string): Course[] =>
    courses.filter((c) => c.isPublished && c.teacherId === teacherUid);

  const getMemberCourses = (member: SocialProfileSummary): Course[] =>
    (member.publicCourseIds || [])
      .map((id) => publishedCoursesById.get(id))
      .filter((c): c is Course => Boolean(c));

  const handleUploadDoc = async (file: File | undefined, kind: 'id' | 'diploma') => {
    if (!file) return;
    setNotice(null);
    setUploadingDoc(kind);
    setDocProgress(0);
    try {
      const res = await uploadToCloudinary(file, {
        folder: kind === 'id' ? 'vokam/cni' : 'vokam/diplomas',
        allowVideo: false,
        onProgress: setDocProgress,
      });
      if (kind === 'id') {
        setIdCardUrl(res.url);
      } else {
        setDiplomaUrl(res.url);
      }
      setNotice(
        kind === 'id'
          ? t('Photo de votre pièce d’identité enregistrée.', 'ID photo uploaded successfully.')
          : t('Photo de votre diplôme enregistrée.', 'Diploma photo uploaded successfully.')
      );
    } catch (err) {
      setNotice(getReadableError(err));
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleToggleFollow = async (target: {
    uid: string;
    name: string;
    role: 'teacher' | 'student';
  }) => {
    if (!userId || target.uid === userId) return;
    const key = `follow_${target.uid}`;
    setBusySocialKey(key);
    try {
      const current = computeSocialStats({
        targetUid: target.uid,
        viewerUid: userId,
        follows,
        likes,
      });
      await toggleFollowUser({
        followerUid: userId,
        followerName: userName,
        targetUid: target.uid,
        targetName: target.name,
        targetRole: target.role,
        currentlyFollowing: current.isFollowing,
      });
      const social = await fetchSocialSnapshot();
      setFollows(social.follows);
      setLikes(social.likes);
    } catch {
      setNotice(
        t('Impossible de mettre à jour l’abonnement.', 'Could not update follow status.')
      );
    } finally {
      setBusySocialKey(null);
    }
  };

  const handleToggleLike = async (target: {
    uid: string;
    role: 'teacher' | 'student';
  }) => {
    if (!userId || target.uid === userId) return;
    const key = `like_${target.uid}`;
    setBusySocialKey(key);
    try {
      const current = computeSocialStats({
        targetUid: target.uid,
        viewerUid: userId,
        follows,
        likes,
      });
      await toggleLikeUser({
        likerUid: userId,
        targetUid: target.uid,
        targetRole: target.role,
        currentlyLiked: current.isLiked,
      });
      const social = await fetchSocialSnapshot();
      setFollows(social.follows);
      setLikes(social.likes);
    } catch {
      setNotice(t('Impossible d’enregistrer votre J’aime.', 'Could not update like.'));
    } finally {
      setBusySocialKey(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const existing = tutors.find((x) => x.uid === userId);
      await upsertTutorProfile({
        uid: userId,
        displayName: userName,
        photoUrl: userMetaByUid.get(userId)?.photoUrl || existing?.photoUrl || '',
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
      setNotice(
        t(
          'Profil enregistré et vérifié automatiquement.',
          'Profile saved and verified automatically.'
        )
      );
      await loadAll();
    } catch {
      setNotice(
        t(
          'Impossible d’enregistrer votre profil pour le moment.',
          'Could not save your profile right now.'
        )
      );
    }
  };

  const handleSendReview = async () => {
    if (!ratingTarget) return;
    try {
      const cleanComment = sanitizeCommentText(reviewText, 600);
      await submitTutorReview({
        teacherId: ratingTarget.uid,
        authorId: userId,
        authorName: userName,
        stars,
        comment: cleanComment,
      });
      setExpandedCommentsUid(ratingTarget.uid);
      setRatingTarget(null);
      setReviewText('');
      setNotice(t('Merci pour votre avis et commentaire !', 'Thank you for your review and comment!'));
      await loadAll();
    } catch {
      setNotice(
        t(
          'Impossible d’envoyer votre avis pour le moment.',
          'Could not submit your review right now.'
        )
      );
    }
  };

  const handleDeleteComment = async (reviewId: string) => {
    try {
      await deleteTutorReview(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setNotice(t('Commentaire supprimé.', 'Comment deleted.'));
    } catch {
      setNotice(t('Impossible de supprimer ce commentaire.', 'Could not delete this comment.'));
    }
  };

  const formatDateShort = (ms: number) => {
    if (!ms) return '';
    try {
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(ms));
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl overflow-hidden border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-sky-300">
            {t('Profils & Communauté', 'Profiles & Community')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            {t('Rechercher enseignants & élèves', 'Search teachers & students')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
            {t(
              'Retrouvez d’autres enseignants et élèves, suivez-les et rejoignez les mêmes cours qu’eux.',
              'Find other teachers and students, follow them, and join the same courses.'
            )}
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              <strong className="text-slate-900 dark:text-white">{myStats.followersCount}</strong>{' '}
              {t('abonnés', 'followers')}
            </span>
            <span>
              <strong className="text-slate-900 dark:text-white">{myStats.followingCount}</strong>{' '}
              {t('suivis', 'following')}
            </span>
            <span className="inline-flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              <strong className="text-slate-900 dark:text-white">{myStats.likesCount}</strong>{' '}
              {t('j’aime', 'likes')}
            </span>
          </div>
          {effectiveRole === 'teacher' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowEditor((v) => !v)}
                className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-semibold transition-colors cursor-pointer"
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

      {/* Directory Switcher */}
      <div className="flex flex-wrap gap-1 p-1 bg-[#E0F2FE] dark:bg-[#152D4A] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setDirectoryTab('all')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            directoryTab === 'all'
              ? 'bg-white dark:bg-[#0B1B30] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          {t(`Tous (${tutors.length + studentMembers.length})`, `All (${tutors.length + studentMembers.length})`)}
        </button>
        <button
          type="button"
          onClick={() => setDirectoryTab('teachers')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            directoryTab === 'teachers'
              ? 'bg-white dark:bg-[#0B1B30] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BadgeCheck className="w-3.5 h-3.5" />
          {t(`Enseignants (${tutors.length})`, `Teachers (${tutors.length})`)}
        </button>
        <button
          type="button"
          onClick={() => setDirectoryTab('students')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            directoryTab === 'students'
              ? 'bg-white dark:bg-[#0B1B30] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          {t(`Élèves (${studentMembers.length})`, `Students (${studentMembers.length})`)}
        </button>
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
          <div className="p-3.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800 space-y-2.5">
            <p className="text-xs font-bold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              {t('Photos de vérification (CNI & diplôme — strictement privées)', 'Verification photos (ID & diploma — strictly private)')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-950 text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer hover:border-sky-500 transition-colors">
                {uploadingDoc === 'id' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {uploadingDoc === 'id'
                    ? `${docProgress}%…`
                    : idCardUrl
                      ? t('CNI ajoutée ✓ (changer)', 'ID uploaded ✓ (replace)')
                      : t('Envoyer photo CNI', 'Upload ID photo')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingDoc !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadDoc(f, 'id');
                  }}
                  className="sr-only"
                />
              </label>

              <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-950 text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer hover:border-sky-500 transition-colors">
                {uploadingDoc === 'diploma' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {uploadingDoc === 'diploma'
                    ? `${docProgress}%…`
                    : diplomaUrl
                      ? t('Diplôme ajouté ✓ (changer)', 'Diploma uploaded ✓ (replace)')
                      : t('Envoyer photo diplôme', 'Upload diploma photo')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingDoc !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadDoc(f, 'diploma');
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
          <button type="submit" disabled={uploadingDoc !== null} className="min-h-[42px] px-5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {t('Enregistrer', 'Save')}
          </button>
        </form>
      )}

      {/* Search & Filters */}
      <div className={`bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-4 grid grid-cols-1 gap-3 ${directoryTab !== 'students' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-1'}`}>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              directoryTab === 'all'
                ? t('Nom, matière, ville…', 'Name, subject, city…')
                : directoryTab === 'teachers'
                  ? t('Matière, nom, ville…', 'Subject, name, city…')
                  : t('Rechercher un élève par nom…', 'Search a student by name…')
            }
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#0B1B30] text-sm text-slate-900 dark:text-white"
          />
        </div>
        {directoryTab !== 'students' && (
          <>
            <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#0B1B30] px-3 py-2.5 text-sm text-slate-900 dark:text-white">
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
          </>
        )}
      </div>

      {/* Teachers Grid */}
      {(directoryTab === 'all' || directoryTab === 'teachers') && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTeachers.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('Aucun profil enseignant trouvé.', 'No tutor profiles found.')}
            </div>
          ) : (
            filteredTeachers.map((tu) => {
              const stats = computeSocialStats({
                targetUid: tu.uid,
                viewerUid: userId,
                follows,
                likes,
              });
              const teacherComments = sortCommentsNewest(
                reviews.filter((r) => r.teacherId === tu.uid)
              );
              const isSelf = tu.uid === userId;
              const isExpanded = expandedCommentsUid === tu.uid;

              return (
                <div
                  key={tu.uid}
                  className="bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-5 flex flex-col justify-between gap-4 vokam-card-lift"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {(() => {
                          const avatarUrl =
                            (tu.photoUrl && tu.photoUrl.startsWith('https://') ? tu.photoUrl : undefined) ||
                            userMetaByUid.get(tu.uid)?.photoUrl;
                          return avatarUrl ? (
                            <img
                              src={avatarUrl}
                              alt={tu.displayName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover border border-sky-200 dark:border-sky-800 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(tu.displayName)}
                            </div>
                          );
                        })()}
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
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-amber-500" />
                        {tu.avgRating || '—'}
                      </span>
                    </div>

                    <p className="text-xs text-violet-700 dark:text-sky-300 font-medium">
                      {tu.subjects.join(' · ')}
                    </p>
                    {tu.bio && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {tu.bio}
                      </p>
                    )}

                    {/* Teacher's courses (follow the same courses) */}
                    {getTeacherCourses(tu.uid).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {getTeacherCourses(tu.uid).slice(0, 2).map((course) => {
                          const joined = enrolledCourseIds.includes(course.id);
                          return (
                            <button
                              key={course.id}
                              type="button"
                              onClick={() => onJoinCourse?.(course.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                joined
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300'
                              }`}
                            >
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[140px]">{course.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Real counters */}
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        <strong className="text-slate-800 dark:text-slate-100">{stats.followersCount}</strong>{' '}
                        {t('abonnés', 'followers')}
                      </span>
                      <span>
                        <strong className="text-slate-800 dark:text-slate-100">{stats.followingCount}</strong>{' '}
                        {t('suivis', 'following')}
                      </span>
                      <span>
                        <strong className="text-slate-800 dark:text-slate-100">{stats.likesCount}</strong>{' '}
                        {t('j’aime', 'likes')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setViewedProfile({
                          uid: tu.uid,
                          displayName: tu.displayName,
                          role: 'teacher',
                          photoUrl:
                            (tu.photoUrl && tu.photoUrl.startsWith('https://') ? tu.photoUrl : undefined) ||
                            userMetaByUid.get(tu.uid)?.photoUrl,
                          bio: tu.bio || userMetaByUid.get(tu.uid)?.bio,
                          specialty: tu.subjects[0] || '',
                          subjects: tu.subjects,
                          city: tu.city,
                          isVerified: tu.isVerified || Boolean(userMetaByUid.get(tu.uid)?.identityVerified),
                          followersCount: stats.followersCount,
                          followingCount: stats.followingCount,
                          likesCount: stats.likesCount,
                          ratingAvg: tu.avgRating,
                          ratingCount: tu.reviewCount,
                          hourlyRateXaf: tu.hourlyRateXaf,
                          courses: getTeacherCourses(tu.uid).map((c) => ({
                            id: c.id,
                            title: c.title,
                            subject: c.subject,
                          })),
                        })
                      }
                      className="text-xs font-semibold text-sky-600 dark:text-sky-300 hover:underline cursor-pointer"
                    >
                      {t('Voir le profil complet', 'View full profile')}
                    </button>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#BAE6FD] dark:border-[#1E3A5F]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-display font-extrabold text-blue-700 dark:text-sky-300 tabular-nums">
                        {formatFcfa(tu.hourlyRateXaf, lang)}/h
                      </span>
                      {!isSelf && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busySocialKey === `follow_${tu.uid}`}
                            onClick={() =>
                              void handleToggleFollow({
                                uid: tu.uid,
                                name: tu.displayName,
                                role: 'teacher',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors disabled:opacity-50 ${
                              stats.isFollowing
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                                : 'bg-blue-700 border-blue-700 text-white hover:bg-blue-800 dark:bg-sky-500 dark:border-violet-600 dark:hover:bg-sky-400'
                            }`}
                          >
                            {stats.isFollowing ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                {t('Abonné', 'Following')}
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-3.5 h-3.5" />
                                {t('S’abonner', 'Follow')}
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busySocialKey === `like_${tu.uid}`}
                            onClick={() =>
                              void handleToggleLike({
                                uid: tu.uid,
                                role: 'teacher',
                              })
                            }
                            aria-label={t('Aimer ce profil', 'Like this profile')}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors disabled:opacity-50 ${
                              stats.isLiked
                                ? 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-rose-300 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${stats.isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                            <span className="tabular-nums">{stats.likesCount}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setExpandedCommentsUid(isExpanded ? null : tu.uid)}
                        className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-violet-400 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {t(
                          `Commentaires (${teacherComments.length})`,
                          `Comments (${teacherComments.length})`
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setRatingTarget(tu)}
                        className="font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
                      >
                        {t('Noter & commenter', 'Rate & comment')}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {teacherComments.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            {t('Aucun commentaire pour le moment.', 'No comments yet.')}
                          </p>
                        ) : (
                          teacherComments.slice(0, 8).map((c) => (
                            <div
                              key={c.id}
                              className="rounded-xl bg-[#F0F9FF] dark:bg-[#0B1B30] p-2.5 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {c.authorName}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 tabular-nums">
                                    <Star className="w-3 h-3 fill-amber-500" />
                                    {c.stars}
                                  </span>
                                  {(isAdmin || c.authorId === userId) && (
                                    <button
                                      type="button"
                                      aria-label={t('Supprimer', 'Delete')}
                                      onClick={() => void handleDeleteComment(c.id)}
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {c.comment && (
                                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {c.comment}
                                </p>
                              )}
                              <p className="text-[10px] text-slate-400">{formatDateShort(c.createdAtMs)}</p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Students Community Grid */}
      {(directoryTab === 'all' || directoryTab === 'students') && (
        <div className="space-y-3">
          {directoryTab === 'all' && studentMembers.length > 0 && (
            <h2 className="text-sm font-bold font-display text-[#0C2340] dark:text-white flex items-center gap-2 pt-2">
              <Users className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              {t('Élèves de la communauté', 'Community students')}
            </h2>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {studentMembers.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('Aucun élève trouvé dans la communauté.', 'No students found in the community yet.')}
            </div>
          ) : (
            studentMembers.map((member) => {
              const stats = computeSocialStats({
                targetUid: member.uid,
                viewerUid: userId,
                follows,
                likes,
              });
              const isSelf = member.uid === userId;
              const memberCourses = getMemberCourses(member);
              return (
                <div
                  key={member.uid}
                  className="bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      {member.photoUrl ? (
                        <img
                          src={member.photoUrl}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-sky-200 dark:border-sky-800 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(member.displayName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            setViewedProfile({
                              uid: member.uid,
                              displayName: member.displayName,
                              role: 'student',
                              photoUrl: member.photoUrl,
                              bio: member.bio,
                              isVerified: member.identityVerified,
                              followersCount: stats.followersCount,
                              followingCount: stats.followingCount,
                              likesCount: stats.likesCount,
                              courses: memberCourses.map((c) => ({
                                id: c.id,
                                title: c.title,
                                subject: c.subject,
                              })),
                            })
                          }
                          className="text-sm font-semibold text-[#0C2340] dark:text-white hover:text-sky-600 dark:hover:text-sky-300 flex items-center gap-1 text-left cursor-pointer"
                        >
                          <span className="truncate">{member.displayName} {isSelf ? t('(Vous)', '(You)') : ''}</span>
                          {member.identityVerified && (
                            <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </button>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {stats.followersCount} {t('abonnés', 'followers')} · {stats.followingCount} {t('suivis', 'following')}
                        </p>
                      </div>
                    </div>

                    {memberCourses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {memberCourses.slice(0, 2).map((course) => {
                          const joined = enrolledCourseIds.includes(course.id);
                          return (
                            <button
                              key={course.id}
                              type="button"
                              onClick={() => onJoinCourse?.(course.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                joined
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300'
                              }`}
                            >
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[140px]">{course.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {!isSelf && (
                    <div className="flex items-center gap-2 pt-2 border-t border-[#BAE6FD] dark:border-[#1E3A5F]">
                      <button
                        type="button"
                        disabled={busySocialKey === `follow_${member.uid}`}
                        onClick={() =>
                          void handleToggleFollow({
                            uid: member.uid,
                            name: member.displayName,
                            role: 'student',
                          })
                        }
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors disabled:opacity-50 ${
                          stats.isFollowing
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                            : 'bg-blue-700 border-blue-700 text-white hover:bg-blue-800 dark:bg-sky-500 dark:border-violet-600 dark:hover:bg-sky-400'
                        }`}
                      >
                        {stats.isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            {t('Abonné', 'Following')}
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            {t('Suivre', 'Follow')}
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={busySocialKey === `like_${member.uid}`}
                        onClick={() =>
                          void handleToggleLike({
                            uid: member.uid,
                            role: 'student',
                          })
                        }
                        aria-label={t('Aimer ce profil', 'Like this profile')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors disabled:opacity-50 ${
                          stats.isLiked
                            ? 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-rose-300 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${stats.isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                        <span className="tabular-nums">{stats.likesCount}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          </div>
        </div>
      )}

      {ratingTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRatingTarget(null);
          }}
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('Noter & commenter', 'Rate & comment')} — {ratingTarget.displayName}
            </h3>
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
            <textarea
              rows={3}
              maxLength={600}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder={t('Votre commentaire sur cet enseignant…', 'Your comment on this teacher…')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRatingTarget(null)} className="px-3 py-2 text-xs font-medium cursor-pointer text-slate-600 dark:text-slate-300">
                {t('Annuler', 'Cancel')}
              </button>
              <button type="button" onClick={() => void handleSendReview()} className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">
                {t('Publier', 'Submit')}
              </button>
            </div>
          </div>
        </div>
      )}

      <PublicProfileModal
        profile={viewedProfile}
        currentUserId={userId}
        enrolledCourseIds={enrolledCourseIds}
        onJoinCourse={onJoinCourse}
        isFollowing={
          viewedProfile
            ? computeSocialStats({
                targetUid: viewedProfile.uid,
                viewerUid: userId,
                follows,
                likes,
              }).isFollowing
            : false
        }
        isLiked={
          viewedProfile
            ? computeSocialStats({
                targetUid: viewedProfile.uid,
                viewerUid: userId,
                follows,
                likes,
              }).isLiked
            : false
        }
        onToggleFollow={(uid) => {
          if (!viewedProfile) return;
          void handleToggleFollow({
            uid,
            name: viewedProfile.displayName,
            role: viewedProfile.role === 'teacher' ? 'teacher' : 'student',
          });
        }}
        onToggleLike={(uid) => {
          if (!viewedProfile) return;
          void handleToggleLike({
            uid,
            role: viewedProfile.role === 'teacher' ? 'teacher' : 'student',
          });
        }}
        onClose={() => setViewedProfile(null)}
      />
    </div>
  );
}
