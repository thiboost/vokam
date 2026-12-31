import React from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  BookOpen,
  Heart,
  MapPin,
  MessageSquare,
  Star,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getInitials } from '../lib/validation';
import { useLanguage } from '../contexts/LanguageContext';

export interface PublicProfileData {
  uid: string;
  displayName: string;
  role: 'teacher' | 'student' | 'admin';
  photoUrl?: string;
  bio?: string;
  specialty?: string;
  subjects?: string[];
  city?: string;
  isVerified?: boolean;
  followersCount: number;
  followingCount: number;
  likesCount: number;
  ratingAvg?: number;
  ratingCount?: number;
  hourlyRateXaf?: number;
  courses?: Array<{ id: string; title: string; subject: string }>;
}

interface PublicProfileModalProps {
  profile: PublicProfileData | null;
  currentUserId: string;
  isFollowing: boolean;
  isLiked: boolean;
  enrolledCourseIds?: string[];
  onJoinCourse?: (courseId: string) => void;
  onToggleFollow?: (uid: string) => void;
  onToggleLike?: (uid: string) => void;
  onStartMessage?: (profile: PublicProfileData) => void;
  onClose: () => void;
}

export function PublicProfileModal({
  profile,
  currentUserId,
  isFollowing,
  isLiked,
  enrolledCourseIds = [],
  onJoinCourse,
  onToggleFollow,
  onToggleLike,
  onStartMessage,
  onClose,
}: PublicProfileModalProps) {
  const { t } = useLanguage();
  if (!profile) return null;

  const isSelf = profile.uid === currentUserId;
  const safePhoto =
    profile.photoUrl && profile.photoUrl.startsWith('https://') ? profile.photoUrl : null;

  const roleLabel =
    profile.role === 'teacher'
      ? t('Enseignant', 'Teacher')
      : profile.role === 'admin'
        ? t('Administration', 'Admin')
        : t('Apprenant', 'Learner');

  const content = (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={profile.displayName}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 shadow-2xl overflow-hidden animate-modal-pop">
        {/* Sky banner */}
        <div className="h-24 bg-gradient-to-r from-sky-500 via-sky-400 to-cyan-400 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Fermer', 'Close')}
            className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-white/90 text-sky-950 hover:bg-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pb-6">
          <div className="-mt-10 flex items-end justify-between gap-4">
            {safePhoto ? (
              <img
                src={safePhoto}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-2xl object-cover border-4 border-white dark:border-[#0E2038] bg-sky-100 shadow-md"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl border-4 border-white dark:border-[#0E2038] bg-sky-600 text-white flex items-center justify-center font-display font-bold text-2xl shadow-md">
                {getInitials(profile.displayName)}
              </div>
            )}

            {!isSelf && (
              <div className="flex items-center gap-2 pb-1">
                {onToggleLike && (
                  <button
                    type="button"
                    onClick={() => onToggleLike(profile.uid)}
                    className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      isLiked
                        ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                        : 'bg-white dark:bg-slate-900 border-sky-200 dark:border-sky-800 text-slate-700 dark:text-slate-200 hover:border-rose-300'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                    {isLiked ? t('Aimé', 'Liked') : t('J’aime', 'Like')}
                  </button>
                )}
                {onToggleFollow && (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(profile.uid)}
                    className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      isFollowing
                        ? 'bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100'
                        : 'bg-sky-600 text-white hover:bg-sky-700'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        {t('Suivi', 'Following')}
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        {t('Suivre', 'Follow')}
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-[#0C2340] dark:text-white break-words">
                {profile.displayName}
              </h2>
              {profile.isVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300 bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 rounded-md">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {t('Certifié', 'Verified')}
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-300 flex flex-wrap items-center gap-2">
              <span>{roleLabel}</span>
              {profile.specialty && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">{profile.specialty}</span>
                </>
              )}
              {profile.city && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-normal">
                    <MapPin className="w-3 h-3" />
                    {profile.city}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Stats row */}
          <div className="mt-4 grid grid-cols-3 gap-2.5 p-3 rounded-2xl bg-sky-50/80 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/60">
            <div className="text-center">
              <p className="font-display text-lg font-bold text-[#0C2340] dark:text-white tabular-nums">
                {profile.followersCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                <Users className="w-3 h-3" />
                {t('Abonnés', 'Followers')}
              </p>
            </div>
            <div className="text-center border-x border-sky-200/70 dark:border-sky-800/60">
              <p className="font-display text-lg font-bold text-[#0C2340] dark:text-white tabular-nums">
                {profile.followingCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('Suivis', 'Following')}
              </p>
            </div>
            <div className="text-center">
              <p className="font-display text-lg font-bold text-[#0C2340] dark:text-white tabular-nums">
                {profile.likesCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                <Heart className="w-3 h-3 text-rose-500" />
                {t('J’aime', 'Likes')}
              </p>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {profile.bio}
            </p>
          )}

          {profile.subjects && profile.subjects.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                {t('Matières', 'Subjects')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {profile.subjects.map((sub) => (
                  <span
                    key={sub}
                    className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 border border-sky-200/70 dark:border-sky-800 text-xs font-medium"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.courses && profile.courses.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                {profile.role === 'teacher'
                  ? t('Cours enseignés', 'Courses taught')
                  : t('Cours suivis', 'Courses followed')}
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {profile.courses.map((course) => {
                  const alreadyJoined = enrolledCourseIds.includes(course.id);
                  return (
                    <div
                      key={course.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0C2340] dark:text-white truncate">
                          {course.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {course.subject}
                        </p>
                      </div>
                      {onJoinCourse && (
                        <button
                          type="button"
                          onClick={() => {
                            onJoinCourse(course.id);
                            onClose();
                          }}
                          className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                            alreadyJoined
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-sky-600 hover:bg-sky-700 text-white'
                          }`}
                        >
                          {alreadyJoined ? t('Ouvrir', 'Open') : t('Suivre ce cours', 'Join course')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-sky-100 dark:border-sky-900/60">
            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              {typeof profile.ratingAvg === 'number' && profile.ratingCount && profile.ratingCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  {profile.ratingAvg.toFixed(1)} ({profile.ratingCount})
                </span>
              ) : null}
              {profile.role === 'teacher' && typeof profile.hourlyRateXaf === 'number' && profile.hourlyRateXaf > 0 ? (
                <span className="font-semibold text-sky-700 dark:text-sky-300">
                  {profile.hourlyRateXaf.toLocaleString('fr-FR')} FCFA / h
                </span>
              ) : null}
            </div>
            {!isSelf && onStartMessage && (
              <button
                type="button"
                onClick={() => {
                  onStartMessage(profile);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {t('Envoyer un message', 'Send message')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : null;
}
