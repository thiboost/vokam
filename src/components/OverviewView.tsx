import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  Megaphone,
  Video,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ResilientImage } from './ResilientImage';
import { QuickAudioSummaryPlayer } from './QuickAudioSummaryPlayer';
import { SasPayCheckoutButton } from './SasPayCheckoutButton';
import { useLanguage } from '../contexts/LanguageContext';
import {
  VOKAM_EDITORIAL_IMAGES,
  getCategoryImage,
} from '../lib/categoryImages';
import {
  PRACTICAL_CATEGORIES,
  VOKAM_BRAND,
  formatFcfa,
  formatVokamDate,
} from '../lib/vokamConfig';
import {
  fetchAnnouncements,
  fetchPracticalTrainings,
  fetchTutorProfiles,
  fetchWorkshops,
} from '../lib/vokamService';
import { getCourseImageUrl } from '../lib/validation';
import type { Course, NavTab, UserRole } from '../types';
import type {
  PracticalTraining,
  TutorProfile,
  VokamAnnouncement,
  WorkshopEvent,
} from '../types/vokam';

interface OverviewViewProps {
  isAuthenticated: boolean;
  userId?: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin?: boolean;
  courses: Course[];
  onNavigate: (tab: NavTab) => void;
  onSelectCategory?: (categoryId: string) => void;
  onSelectCourseAndOpen: (
    courseId: string,
    target: 'courses' | 'video' | 'messages' | 'assignments'
  ) => void;
  onLogin: () => void;
  rememberSession?: boolean;
  onToggleRememberSession?: (value: boolean) => void;
  onSeedSample: () => Promise<void>;
  seeding: boolean;
  enrolledCourseIds?: string[];
  isRegistered?: boolean;
}

const CATEGORY_HINTS: Record<string, { fr: string; en: string }> = {
  coding: { fr: 'Web, Python & bases', en: 'Web, Python & logic' },
  ai: { fr: 'Outils & automatisation', en: 'Tools & automation' },
  editing: { fr: 'Vidéo, son & visuels', en: 'Video, audio & design' },
  music: { fr: 'Instruments & studio', en: 'Instruments & studio' },
  books: { fr: 'Lecture & rédaction', en: 'Reading & writing' },
  languages: { fr: 'Français, anglais & oral', en: 'French, English & speaking' },
  office: { fr: 'Excel, Word & emploi', en: 'Excel, Word & career' },
  other: { fr: 'Ateliers sur mesure', en: 'Custom workshops' },
};

export function OverviewView({
  isAuthenticated,
  userId,
  userName,
  effectiveRole,
  courses,
  onNavigate,
  onSelectCategory,
  onSelectCourseAndOpen,
  onLogin,
  rememberSession = false,
  onToggleRememberSession,
  enrolledCourseIds = [],
}: OverviewViewProps) {
  const { lang, t } = useLanguage();
  const [trainings, setTrainings] = useState<PracticalTraining[]>([]);
  const [workshops, setWorkshops] = useState<WorkshopEvent[]>([]);
  const [teachers, setTeachers] = useState<TutorProfile[]>([]);
  const [announcements, setAnnouncements] = useState<VokamAnnouncement[]>([]);

  useEffect(() => {
    if (!isAuthenticated) {
      setTrainings([]);
      setWorkshops([]);
      setTeachers([]);
      setAnnouncements([]);
      return;
    }
    let cancelled = false;
    void Promise.all([
      fetchPracticalTrainings(),
      fetchWorkshops(),
      fetchTutorProfiles(),
      fetchAnnouncements(),
    ])
      .then(([tr, ws, tu, ann]) => {
        if (cancelled) return;
        setTrainings(tr.filter((x) => !x.isHidden).slice(0, 4));
        setWorkshops(ws.filter((x) => !x.isHidden).slice(0, 3));
        setTeachers(tu.filter((x) => x.isVerified && !x.isSuspended).slice(0, 4));
        const activeAnn = ann.filter((a) => a.isActive);
        setAnnouncements(activeAnn.slice(0, 3));
      })
      .catch(() => {
        if (cancelled) return;
        setTrainings([]);
        setWorkshops([]);
        setTeachers([]);
        setAnnouncements([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const ongoingCourses = courses.filter((c) => c.isPublished).slice(0, 6);

  const levelLabel = (lvl: string) => {
    if (lvl === 'beginner') return t('Débutant', 'Beginner');
    if (lvl === 'intermediate') return t('Intermédiaire', 'Intermediate');
    if (lvl === 'advanced') return t('Avancé', 'Advanced');
    return lvl;
  };

  return (
    <div className="space-y-14 sm:space-y-20">
      {/* 1. EDITORIAL SPLIT HERO */}
      <section className="rounded-3xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center gap-6">
          <div className="space-y-4">
            <p className="text-xs font-semibold tracking-[0.01em] text-[#0284C7] dark:text-[#38BDF8]">
              <span data-no-translate="true">Vokam</span>
              <span className="mx-2 text-[#D8D3C6] dark:text-[#33415C]" aria-hidden="true">·</span>
              <span className="text-[#476282] dark:text-[#93B4D8] font-medium">
                {t('Cameroun & International', 'Cameroon & Worldwide')}
              </span>
            </p>

            <h1 className="font-display font-extrabold text-[clamp(2.05rem,3.7vw,3.25rem)] leading-[1.05] tracking-[-0.032em] text-[#0C2340] dark:text-[#F0F9FF]">
              {t(
                "Les autres s'arrêtent quand internet s'arrête. Vokam continue par appel.",
                'Others stop when the internet stops. Vokam continues by phone call.'
              )}
            </h1>

            <p className="text-[15px] sm:text-base text-[#476282] dark:text-[#93B4D8] leading-relaxed max-w-xl">
              {isAuthenticated
                ? `${t('Bienvenue', 'Welcome')} ${userName}. ${lang === 'en' ? VOKAM_BRAND.slogan.en : VOKAM_BRAND.slogan.fr}`
                : lang === 'en'
                  ? VOKAM_BRAND.slogan.en
                  : VOKAM_BRAND.slogan.fr}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('video')}
                  className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#0C2340] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Video className="w-4 h-4" />
                  {t('Ouvrir une séance live', 'Open a live lesson')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('trainings')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0C2340] dark:text-[#F0F9FF] hover:text-[#0284C7] dark:hover:text-[#38BDF8] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{t('Explorer les formations', 'Explore skills')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <GoogleSignInButton onClick={onLogin} />
                  <a
                    href="#categories"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0C2340] dark:text-[#F0F9FF] hover:text-[#0284C7] dark:hover:text-[#38BDF8] transition-colors whitespace-nowrap"
                  >
                    <span>{t('Voir les catégories', 'Browse categories')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
                {onToggleRememberSession && (
                  <label className="inline-flex items-center gap-2 text-xs text-[#476282] dark:text-[#93B4D8] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberSession}
                      onChange={(e) => onToggleRememberSession(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-[#7DD3FC] accent-[#0284C7] dark:accent-[#38BDF8] cursor-pointer"
                    />
                    <span>
                      {t(
                        'Rester connecté sur cet appareil',
                        'Stay signed in on this device'
                      )}
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 relative min-h-[260px] sm:min-h-[340px] lg:min-h-full bg-[#0284C7]">
          <ResilientImage
            src={VOKAM_EDITORIAL_IMAGES.callContinuity}
            loading="eager"
            alt={t(
              'Élève poursuivant calmement son cours par appel téléphonique au Cameroun',
              'Student calmly continuing a lesson by phone call in Cameroon'
            )}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0A0F1A]/90 via-[#0A0F1A]/45 to-transparent pointer-events-none" />
          <p className="absolute bottom-4 left-5 right-5 text-xs font-medium text-white leading-relaxed">
            {t(
              'Coupure réseau ? Le minuteur se met en pause puis reprend sur appel confirmé.',
              'Network drop? The timer pauses automatically and resumes on a confirmed call.'
            )}
          </p>
        </div>
      </section>

      {/* 2. QUIET TRUST & PRECISION STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#BAE6FD] dark:border-[#1E3A5F] lg:divide-x divide-[#BAE6FD] dark:divide-[#1E3A5F]">
        {[
          {
            stat: '02',
            title: t('Systèmes couverts', 'School systems'),
            detail: t('Francophone & Anglophone', 'Francophone & Anglophone'),
          },
          {
            stat: '2–6',
            title: t('Petits groupes', 'Small groups'),
            detail: t('Élèves par séance encadrée', 'Students per guided group'),
          },
          {
            stat: '100%',
            title: t('Prorata réel', 'Exact billing'),
            detail: t('Minutes réellement enseignées', 'Only actual minutes taught'),
          },
          {
            stat: t('1 clic', '1 click'),
            title: t('Preuve parent', 'Parent proof'),
            detail: t('Envoi WhatsApp personnalisé', 'Personal WhatsApp report'),
          },
        ].map((item, idx) => (
          <div
            key={item.stat}
            className={`px-3 sm:px-6 py-5 sm:py-6 ${
              idx >= 2 ? 'border-t border-[#BAE6FD] dark:border-[#1E3A5F] lg:border-t-0' : ''
            } ${
              idx % 2 === 1 ? 'border-l border-[#BAE6FD] dark:border-[#1E3A5F] lg:border-l-0' : ''
            }`}
          >
            <p className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#38BDF8] tabular-nums">
              {item.stat}
            </p>
            <p className="text-sm font-semibold text-[#0C2340] dark:text-[#F0F9FF] mt-1">
              {item.title}
            </p>
            <p className="text-xs text-[#476282] dark:text-[#93B4D8] mt-0.5">
              {item.detail}
            </p>
          </div>
        ))}
      </section>

      {/* 2B. STUDENT QUICK AUDIO RECAP PLAYER */}
      {isAuthenticated && userId && effectiveRole === 'student' && (
        <QuickAudioSummaryPlayer userId={userId} onNavigate={onNavigate} />
      )}

      {/* 3. THREE CORE PILLARS */}
      <section id="pillars" className="space-y-7 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
              {t('Trois parcours', 'Three pathways')}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF]">
              {t('De l’école primaire aux concours et métiers pratiques', 'From primary school to competitive exams and practical trades')}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              index: '01',
              tab: 'tutoring' as NavTab,
              kicker: t('Scolaire', 'Academic'),
              image: VOKAM_EDITORIAL_IMAGES.tutoring,
              alt: t('Répétitions scolaires Vokam', 'Vokam school tutoring'),
              title: t('Répétitions scolaires', 'School Tutoring'),
              desc: t(
                'SIL à Terminale et Class 1 à Upper Sixth. Diagnostic 10 questions, compte à rebours examen et groupes de 2 à 6 élèves.',
                'SIL to Terminale and Class 1 to Upper Sixth. 10-question diagnostic, exam countdown and small groups of 2–6.'
              ),
            },
            {
              index: '02',
              tab: 'trainings' as NavTab,
              kicker: t('Pratique', 'Practical'),
              image: VOKAM_EDITORIAL_IMAGES.practical,
              alt: t('Formations pratiques Vokam', 'Vokam practical trainings'),
              title: t('Formations pratiques', 'Practical Trainings'),
              desc: t(
                'Programmation, IA, montage, musique, écriture, langues et bureautique avec projets notés et certificat vérifiable.',
                'Coding, AI, editing, music, writing, languages and office skills with graded projects and verifiable certificates.'
              ),
            },
            {
              index: '03',
              tab: 'concours' as NavTab,
              kicker: t('Concours', 'Exams'),
              image: VOKAM_EDITORIAL_IMAGES.concours,
              alt: t('Prépa concours Vokam', 'Vokam exam prep'),
              title: t('Prépa concours', 'Exam Prep'),
              desc: t(
                'ENAM, ENS, Polytechnique, FMSB, ESSEC, police, bourses et concours internationaux avec épreuves blanches chronométrées.',
                'ENAM, ENS, Polytechnique, FMSB, ESSEC, scholarships and international exams with timed mock tests.'
              ),
            },
          ].map((card) => (
            <button
              key={card.tab}
              type="button"
              onClick={() => onNavigate(card.tab)}
              className="group text-left rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] overflow-hidden flex flex-col cursor-pointer vokam-card-lift hover:border-[#0284C7] dark:hover:border-[#38BDF8]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#E0F2FE] dark:bg-[#152D4A]">
                <ResilientImage
                  src={card.image}
                  alt={card.alt}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#476282] dark:text-[#93B4D8]">
                    <span className="font-mono text-[#0284C7] dark:text-[#38BDF8] font-semibold">{card.index}.</span>{' '}
                    {card.kicker}
                  </p>
                  <h3 className="font-display font-bold text-xl text-[#0C2340] dark:text-[#F0F9FF] tracking-tight">
                    {card.title}
                  </h3>
                  <p className="text-sm text-[#476282] dark:text-[#93B4D8] leading-relaxed">
                    {card.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] pt-3 border-t border-[#BAE6FD] dark:border-[#1E3A5F]">
                  {t('Explorer le parcours', 'Explore pathway')}
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4. ALL 8 PRACTICAL CATEGORIES WITH DEDICATED PHOTOGRAPHS */}
      <section id="categories" className="space-y-7 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
              {t('Catalogue visuel', 'Visual catalog')}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF]">
              {t('Catégories pratiques', 'Practical categories')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectCategory?.('all');
              onNavigate('trainings');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer whitespace-nowrap w-fit"
          >
            {t('Voir tout le catalogue', 'View full catalog')}
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {PRACTICAL_CATEGORIES.map((cat) => {
            const label = lang === 'en' ? cat.labelEn : cat.labelFr;
            const hint = lang === 'en' ? CATEGORY_HINTS[cat.id]?.en : CATEGORY_HINTS[cat.id]?.fr;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSelectCategory?.(cat.id);
                  onNavigate('trainings');
                }}
                className="group relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#0284C7] text-left cursor-pointer border border-[#BAE6FD] dark:border-[#1E3A5F] vokam-card-lift"
              >
                <ResilientImage
                  src={getCategoryImage(cat.id)}
                  alt={label}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0F1A]/90 via-[#0A0F1A]/35 to-transparent transition-opacity duration-200 group-hover:from-[#0A0F1A]/95" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-col gap-0.5">
                  <span className="font-display font-bold text-sm sm:text-base text-white leading-snug">
                    {label}
                  </span>
                  {hint && (
                    <span className="text-[11px] sm:text-xs text-[#E4E0D5]/90 leading-snug">
                      {hint}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. HOW CALL CONTINUITY WORKS — SIGNATURE MIDNIGHT BAND */}
      <section
        id="continuity"
        className="rounded-3xl bg-[#0284C7] text-[#F0F9FF] border border-[#1B2F52] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch scroll-mt-24"
      >
        <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#081120]">
          <ResilientImage
            src={VOKAM_EDITORIAL_IMAGES.hero}
            alt={t('Étudiante avec casque et cahier pendant un appel de cours', 'Student wearing headphones taking notes on a lesson call')}
            className="w-full h-full object-cover object-center"
          />
        </div>

        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center gap-7">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#38BDF8]">
              {t('Fiabilité hors connexion', 'Offline continuity')}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white">
              {t('Une coupure ne gâche jamais une séance', 'A connection drop never ruins a lesson')}
            </h2>
          </div>

          <div className="divide-y divide-white/12">
            {[
              {
                num: '01',
                title: t('Pause automatique du compteur', 'Automatic timer pause'),
                body: t(
                  'Dès que la connexion tombe, le minuteur se fige. Les notes du tableau et le chat restent enregistrés jusqu’au retour du réseau.',
                  'As soon as the connection drops, the timer freezes. Board notes and chat stay saved until you reconnect.'
                ),
              },
              {
                num: '02',
                title: t('Bascule directe par appel vocal', 'One-tap phone call fallback'),
                body: t(
                  'Après 30 secondes hors ligne, le numéro de l’interlocuteur s’affiche prêt à appeler. L’enseignant confirme l’appel pour relancer le temps.',
                  'After 30 seconds offline, the other person’s number is ready to dial. The teacher confirms the call to resume billing.'
                ),
              },
              {
                num: '03',
                title: t('Preuve claire envoyée au parent', 'Clear parent report'),
                body: t(
                  'En fin de séance, Vokam prépare le message WhatsApp personnalisé avec minutes réelles, devoir, fiche de révision et lien de suivi.',
                  'When the lesson ends, Vokam prepares a personal WhatsApp report with actual minutes, homework, study sheet and tracking link.'
                ),
              },
            ].map((step) => (
              <div key={step.num} className="py-4 first:pt-0 last:pb-0 flex gap-4 sm:gap-5 items-start">
                <span className="font-mono text-sm font-semibold text-[#38BDF8] pt-0.5 tabular-nums shrink-0">
                  {step.num}
                </span>
                <div className="space-y-1">
                  <h3 className="font-display font-bold text-base text-white">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#B8C2D4] leading-relaxed">
                    {step.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5b. ANNOUNCEMENTS & ONGOING COURSES (BROWSE BEFORE PAYING & JOINING) */}
      {isAuthenticated && (announcements.length > 0 || ongoingCourses.length > 0) && (
        <section className="space-y-8">
          {announcements.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF] flex items-center gap-2.5">
                  <Megaphone className="w-6 h-6 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                  {t('Annonces récentes', 'Latest announcements')}
                </h2>
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                {announcements.map((ann) => (
                  <article
                    key={ann.id}
                    className="rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-5 space-y-2"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0284C7] dark:text-[#38BDF8]">
                      {ann.audience === 'teachers'
                        ? t('Enseignants', 'Teachers')
                        : ann.audience === 'students'
                          ? t('Élèves', 'Students')
                          : t('Tous les membres', 'Everyone')}
                    </p>
                    <h3 className="font-display font-bold text-base text-[#0C2340] dark:text-[#F0F9FF]">
                      {lang === 'en' ? ann.titleEn || ann.titleFr : ann.titleFr || ann.titleEn}
                    </h3>
                    <p className="text-xs text-[#476282] dark:text-[#93B4D8] leading-relaxed line-clamp-3">
                      {lang === 'en' ? ann.bodyEn || ann.bodyFr : ann.bodyFr || ann.bodyEn}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}

          {ongoingCourses.length > 0 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF] flex items-center gap-2.5">
                    <BookOpen className="w-6 h-6 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                    {t('Cours en cours', 'Ongoing courses')}
                  </h2>
                  <p className="text-sm text-[#476282] dark:text-[#93B4D8]">
                    {t(
                      'Consultez les cours ouverts, payez via SasPay et rejoignez celui qui vous convient quand vous êtes prêt(e).',
                      'Browse open courses, pay via SasPay, and join whenever you are ready.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {t('Tout voir', 'View all')}
                </button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {ongoingCourses.map((course) => {
                  const joined = enrolledCourseIds.includes(course.id);
                  return (
                    <div
                      key={course.id}
                      className="rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] overflow-hidden flex flex-col justify-between vokam-card-lift"
                    >
                      <div>
                        <div className="aspect-[16/9] w-full overflow-hidden bg-[#E0F2FE] dark:bg-[#152D4A]">
                          <ResilientImage
                            src={getCourseImageUrl(course.imageKey)}
                            alt={course.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-4 space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                            {course.subject} · {course.level}
                          </p>
                          <h3 className="font-display font-bold text-base text-[#0C2340] dark:text-[#F0F9FF] line-clamp-2">
                            {course.title}
                          </h3>
                          <p className="text-xs text-[#476282] dark:text-[#93B4D8]">
                            {course.teacherName}
                          </p>
                        </div>
                      </div>
                      <div className="px-4 pb-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCourseAndOpen(course.id, 'courses')}
                          className={`flex-1 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                            joined
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
                          }`}
                        >
                          {joined
                            ? t('Continuer le cours', 'Continue course')
                            : t('Voir & rejoindre', 'View & join')}
                        </button>
                        {!joined && (
                          <SasPayCheckoutButton
                            amountXaf={4000}
                            label={`Accès cours · ${course.title}`}
                            customerName={userName}
                            buttonLabel={t('Payer (SasPay)', 'Pay (SasPay)')}
                            compact
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 6. POPULAR TRAININGS (DYNAMIC) */}
      {trainings.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF]">
              {t('Formations populaires', 'Popular trainings')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('trainings')}
              className="text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer whitespace-nowrap"
            >
              {t('Tout voir', 'View all')}
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {trainings.map((tr) => {
              const cat = PRACTICAL_CATEGORIES.find((c) => c.id === tr.categoryId);
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => onNavigate('trainings')}
                  className="group text-left rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] overflow-hidden flex flex-col cursor-pointer vokam-card-lift hover:border-[#0284C7] dark:hover:border-[#38BDF8]"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#E0F2FE] dark:bg-[#152D4A]">
                    <ResilientImage
                      src={getCategoryImage(tr.categoryId)}
                      alt={tr.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-[#476282] dark:text-[#93B4D8]">
                        {cat ? (lang === 'en' ? cat.labelEn : cat.labelFr) : t('Pratique', 'Skill')}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {levelLabel(tr.level)}
                      </p>
                      <h3 className="font-display font-bold text-sm text-[#0C2340] dark:text-[#F0F9FF] line-clamp-2">
                        {tr.title}
                      </h3>
                    </div>
                    <p className="text-sm font-bold text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
                      {formatFcfa(tr.priceFullXaf || tr.priceSessionXaf, lang)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. UPCOMING WORKSHOPS (DYNAMIC) */}
      {workshops.length > 0 && (
        <section className="space-y-6">
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF]">
            {t('Ateliers à venir', 'Upcoming workshops')}
          </h2>
          <div className="grid md:grid-cols-3 gap-5">
            {workshops.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onNavigate('trainings')}
                className="text-left rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-5 space-y-2.5 cursor-pointer vokam-card-lift hover:border-[#0284C7] dark:hover:border-[#38BDF8]"
              >
                <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                  {formatVokamDate(w.dateIso, lang)}
                </p>
                <h3 className="font-display font-bold text-base text-[#0C2340] dark:text-[#F0F9FF]">
                  {w.title}
                </h3>
                <p className="text-xs text-[#476282] dark:text-[#93B4D8] tabular-nums pt-2 border-t border-[#BAE6FD] dark:border-[#1E3A5F] flex items-center justify-between">
                  <span>{Math.max(0, w.maxSeats - w.registeredIds.length)} {t('places restantes', 'seats left')}</span>
                  <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">{formatFcfa(w.priceXaf, lang)}</span>
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 8. VERIFIED TEACHERS */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {t('Identité contrôlée', 'Identity verified')}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0C2340] dark:text-[#F0F9FF]">
              {t('Enseignants vérifiés', 'Verified teachers')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('teachers')}
            className="text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline cursor-pointer whitespace-nowrap w-fit"
          >
            {t('Découvrir l’annuaire', 'Browse directory')}
          </button>
        </div>

        {teachers.length === 0 ? (
          <button
            type="button"
            onClick={() => onNavigate('teachers')}
            className="group w-full rounded-3xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] overflow-hidden grid grid-cols-1 md:grid-cols-12 text-left cursor-pointer items-stretch vokam-card-lift hover:border-[#0284C7] dark:hover:border-[#38BDF8]"
          >
            <div className="md:col-span-5 aspect-[16/9] md:aspect-auto md:min-h-[220px] bg-[#0284C7] overflow-hidden">
              <ResilientImage
                src={VOKAM_EDITORIAL_IMAGES.teachers}
                alt={t('Enseignant vérifié Vokam', 'Vokam verified teacher')}
                className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
            <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center gap-3">
              <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                {t('Sécurité & pédagogie', 'Safety & pedagogy')}
              </p>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#0C2340] dark:text-[#F0F9FF] tracking-tight max-w-lg">
                {t(
                  'Trouvez un enseignant qualifié ou déposez votre dossier de vérification',
                  'Find a qualified teacher or submit your verification documents'
                )}
              </h3>
              <p className="text-sm text-[#476282] dark:text-[#93B4D8] max-w-lg leading-relaxed">
                {t(
                  'Chaque compte est vérifié automatiquement à l’inscription grâce à la photo et au numéro de CNI (gardés strictement privés).',
                  'Every account is verified automatically at signup with an ID photo and number (kept strictly private).'
                )}
              </p>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] pt-1">
                {t('Ouvrir l’annuaire des professeurs', 'Open teacher directory')}
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </button>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {teachers.map((tu) => (
              <button
                key={tu.uid}
                type="button"
                onClick={() => onNavigate('teachers')}
                className="text-left rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-5 space-y-2 cursor-pointer vokam-card-lift hover:border-[#0284C7] dark:hover:border-[#38BDF8]"
              >
                <div className="flex items-center gap-1.5 font-display font-bold text-base text-[#0C2340] dark:text-[#F0F9FF]">
                  <span className="truncate">{tu.displayName}</span>
                  <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>
                <p className="text-xs text-[#476282] dark:text-[#93B4D8]">
                  {tu.city}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
                    {formatFcfa(tu.hourlyRateXaf, lang)}/h
                  </span>
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 9. FAMILY & PARENT TRUST SPLIT */}
      <section
        id="trust"
        className="rounded-3xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch scroll-mt-24"
      >
        <div className="md:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center gap-4">
          <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
            {t('Suivi parent transparent', 'Transparent parent tracking')}
          </p>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0C2340] dark:text-[#F0F9FF] tracking-tight">
            {t(
              'Chaque séance envoie une preuve claire au parent sur WhatsApp',
              'Every lesson sends a clear proof report to parents on WhatsApp'
            )}
          </h2>
          <p className="text-sm sm:text-[15px] text-[#476282] dark:text-[#93B4D8] leading-relaxed max-w-lg">
            {t(
              'Minutes réelles enseignées, fiche de révision, audio résumé, devoir et lien de suivi sans compte. Gérez aussi plusieurs enfants avec un code PIN.',
              'Actual minutes taught, study sheet, audio recap, homework and a no-account tracking link. Manage multiple children with a PIN too.'
            )}
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('family')}
              className="px-5 h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#0C2340] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('Espace famille', 'Family space')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('escrow')}
              className="px-5 h-11 rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#152D4A] hover:border-[#0284C7] dark:hover:border-[#38BDF8] text-sm font-semibold text-[#0C2340] dark:text-[#F0F9FF] transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('Paiements protégés', 'Protected payments')}
            </button>
          </div>
        </div>
        <div className="md:col-span-6 aspect-[16/10] md:aspect-auto md:min-h-[280px] bg-[#0284C7]">
          <ResilientImage
            src={VOKAM_EDITORIAL_IMAGES.family}
            alt={t('Mère et enfant suivant la progression Vokam sur smartphone', 'Mother and child checking Vokam lesson updates')}
            className="w-full h-full object-cover object-center"
          />
        </div>
      </section>
    </div>
  );
}
