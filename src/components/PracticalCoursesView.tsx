import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Plus,
  Share2,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { ResilientImage } from './ResilientImage';
import {
  VOKAM_EDITORIAL_IMAGES,
  getCategoryImage,
} from '../lib/categoryImages';
import {
  PRACTICAL_CATEGORIES,
  buildWhatsappUrl,
  formatFcfa,
  formatVokamDate,
  type EquipmentType,
  type TrainingLevel,
} from '../lib/vokamConfig';
import {
  buildCertificateVerifyLink,
  downloadCertificatePng,
  fetchMyCertificates,
  issueCertificate,
} from '../lib/certificateService';
import {
  createStudentProject,
  createWorkshop,
  fetchPracticalTrainings,
  fetchStudentProjects,
  fetchWorkshops,
  savePracticalTraining,
  toggleWorkshopSignup,
} from '../lib/vokamService';
import { mergeWithStarterTrainings } from '../lib/starterCourses';
import type {
  PracticalTraining,
  StudentProject,
  VokamCertificate,
  WorkshopEvent,
} from '../types/vokam';

interface PracticalCoursesViewProps {
  userId: string;
  userName: string;
  effectiveRole: 'teacher' | 'student';
  initialCategory?: string;
}

export function PracticalCoursesView({
  userId,
  userName,
  effectiveRole,
  initialCategory = 'all',
}: PracticalCoursesViewProps) {
  const { lang, t } = useLanguage();
  const [subTab, setSubTab] = useState<'catalog' | 'workshops' | 'portfolio' | 'certs'>('catalog');
  const [catFilter, setCatFilter] = useState(initialCategory);
  const [trainings, setTrainings] = useState<PracticalTraining[]>([]);
  const [workshops, setWorkshops] = useState<WorkshopEvent[]>([]);
  const [projects, setProjects] = useState<StudentProject[]>([]);
  const [certs, setCerts] = useState<VokamCertificate[]>([]);
  const [selectedTraining, setSelectedTraining] = useState<PracticalTraining | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setCatFilter(initialCategory || 'all');
  }, [initialCategory]);

  // Create training form
  const [showNewTraining, setShowNewTraining] = useState(false);
  const [trTitle, setTrTitle] = useState('');
  const [trCat, setTrCat] = useState('coding');
  const [trDesc, setTrDesc] = useState('');
  const [trLevel, setTrLevel] = useState<TrainingLevel>('beginner');
  const [trEquip, setTrEquip] = useState<EquipmentType>('phone');
  const [trPriceFull, setTrPriceFull] = useState(15000);
  const [trGoal, setTrGoal] = useState('');

  // Create workshop form
  const [wTitle, setWTitle] = useState('');
  const [wDate, setWDate] = useState('');
  const [wSeats, setWSeats] = useState(12);
  const [wPrice] = useState(2000);

  // Submit project form
  const [pTitle, setPTitle] = useState('');
  const [pKind, setPKind] = useState<StudentProject['kind']>('code');
  const [pLink, setPLink] = useState('');
  const [pDesc, setPDesc] = useState('');

  const loadAll = async () => {
    try {
      const [tr, ws, pr, ct] = await Promise.all([
        fetchPracticalTrainings(),
        fetchWorkshops(),
        fetchStudentProjects(),
        fetchMyCertificates(userId),
      ]);
      setTrainings(mergeWithStarterTrainings(tr.filter((x) => !x.isHidden)));
      setWorkshops(ws.filter((x) => !x.isHidden));
      setProjects(pr);
      setCerts(ct);
    } catch {
      setTrainings(mergeWithStarterTrainings([]));
      setNotice(
        t('Chargement du catalogue Vokam hors ligne.', 'Loaded built-in Vokam catalog.')
      );
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const filteredTrainings = trainings.filter(
    (tr) => catFilter === 'all' || tr.categoryId === catFilter
  );

  const levelLabel = (lvl: TrainingLevel) => {
    if (lvl === 'beginner') return t('Débutant', 'Beginner');
    if (lvl === 'intermediate') return t('Intermédiaire', 'Intermediate');
    return t('Avancé', 'Advanced');
  };

  const equipLabel = (eq: EquipmentType) => {
    if (eq === 'phone') return t('Téléphone seul', 'Phone only');
    if (eq === 'computer') return t('Ordinateur', 'Computer');
    if (eq === 'instrument') return t('Instrument', 'Instrument');
    return t('Aucun matériel', 'No equipment');
  };

  const handleCreateTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await savePracticalTraining({
        categoryId: trCat,
        title: trTitle,
        description: trDesc,
        level: trLevel,
        ageRange: '12+',
        language: lang === 'en' ? 'en' : 'fr',
        priceSessionXaf: Math.round(trPriceFull / 5),
        priceFullXaf: trPriceFull,
        equipment: trEquip,
        finalGoal: trGoal || t('Réaliser un projet concret', 'Build a real project'),
        teacherId: userId,
        teacherName: userName,
        modules: [
          { id: 'm1', titleFr: 'Module 1 : Fondamentaux', titleEn: 'Module 1: Fundamentals', durationMin: 45, objective: '', content: '' },
          { id: 'm2', titleFr: 'Module 2 : Pratique guidée', titleEn: 'Module 2: Guided Practice', durationMin: 60, objective: '', content: '' },
          { id: 'm3', titleFr: 'Module 3 : Projet final', titleEn: 'Module 3: Final Project', durationMin: 60, objective: '', content: '' },
        ],
        enrolledCount: 0,
        isFeatured: false,
        isHidden: false,
      });
      setTrTitle('');
      setTrDesc('');
      setTrGoal('');
      setShowNewTraining(false);
      setNotice(t('Formation publiée avec succès.', 'Training published successfully.'));
      await loadAll();
    } catch {
      setNotice(t('Impossible de publier la formation pour le moment.', 'Could not publish training right now.'));
    }
  };

  const handleCreateWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createWorkshop({
        title: wTitle,
        categoryId: trCat,
        description: '',
        dateIso: wDate || new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 16),
        maxSeats: wSeats,
        registeredIds: [],
        priceXaf: wPrice,
        teacherId: userId,
        teacherName: userName,
        roomCode: `WSP-${Math.floor(100 + Math.random() * 899)}`,
        isHidden: false,
      });
      setWTitle('');
      setNotice(t('Atelier en groupe créé.', 'Group workshop created.'));
      await loadAll();
    } catch {
      setNotice(t('Impossible de créer l’atelier pour le moment.', 'Could not create workshop right now.'));
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createStudentProject({
        studentId: userId,
        studentName: userName,
        trainingId: trainings[0]?.id || 'general',
        trainingTitle: trainings[0]?.title || 'Formation Vokam',
        kind: pKind,
        title: pTitle,
        description: pDesc,
        linkOrContent: pLink,
        teacherComment: '',
        gradeOutOf20: null,
      });
      setPTitle('');
      setPDesc('');
      setPLink('');
      setNotice(t('Projet ajouté à votre portfolio.', 'Project added to your portfolio.'));
      await loadAll();
    } catch {
      setNotice(t('Impossible de publier le projet pour le moment.', 'Could not publish project right now.'));
    }
  };

  const handleClaimSampleCert = async (tr: PracticalTraining) => {
    try {
      const cert = await issueCertificate({
        studentId: userId,
        studentName: userName,
        trainingId: tr.id,
        trainingTitle: tr.title,
        teacherName: tr.teacherName,
        scoreOutOf20: effectiveRole === 'teacher' ? 16 : null,
      });
      setNotice(t(`Certificat généré : ${cert.code}`, `Certificate issued: ${cert.code}`));
      await loadAll();
      setSubTab('certs');
    } catch {
      setNotice(t('Impossible de générer le certificat pour le moment.', 'Could not issue certificate right now.'));
    }
  };

  const inputCls =
    'rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] text-slate-900 dark:text-white px-3.5 py-2.5 text-sm placeholder:text-slate-400';

  return (
    <div className="space-y-8">
      {/* Editorial Header Split */}
      <div className="rounded-3xl overflow-hidden border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
            {t('Formations pratiques', 'Practical Trainings')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            {t('Apprendre un métier concret, projet par projet', 'Learn practical skills, project by project')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            {t(
              'Choisissez votre domaine en un coup d’œil, réalisez des projets commentés et obtenez un certificat vérifiable.',
              'Pick your field visually, complete reviewed projects and earn a publicly verifiable certificate.'
            )}
          </p>
          {effectiveRole === 'teacher' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowNewTraining((v) => !v)}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {t('Publier une formation', 'Publish a training')}
              </button>
            </div>
          )}
        </div>
        <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[190px] bg-slate-900">
          <ResilientImage
            src={VOKAM_EDITORIAL_IMAGES.practical}
            loading="eager"
            alt={t('Atelier pratique Vokam', 'Vokam practical workshop')}
            className="w-full h-full object-cover object-center"
          />
        </div>
      </div>

      {/* 8 VISUAL CATEGORY PHOTO CARDS */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            {t('Choisir une catégorie', 'Browse by category')}
          </h2>
          {catFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className="text-xs font-semibold text-blue-700 dark:text-violet-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {t('Afficher toutes les catégories', 'Show all categories')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 sm:gap-3">
          {PRACTICAL_CATEGORIES.map((cat) => {
            const active = catFilter === cat.id;
            const label = lang === 'en' ? cat.labelEn : cat.labelFr;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCatFilter(active ? 'all' : cat.id)}
                className={`group relative aspect-[4/3] rounded-xl overflow-hidden text-left cursor-pointer border transition-all duration-150 ${
                  active
                    ? 'border-blue-700 dark:border-violet-400 ring-2 ring-blue-600/30 dark:ring-violet-400/30 scale-[1.02]'
                    : 'border-[#E3E6F0] dark:border-[#222B45] opacity-90 hover:opacity-100'
                }`}
              >
                <ResilientImage
                  src={getCategoryImage(cat.id)}
                  alt={label}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t ${
                    active
                      ? 'from-blue-950/90 via-violet-950/45 to-transparent'
                      : 'from-slate-950/88 via-slate-950/35 to-transparent'
                  }`}
                />
                <span className="absolute inset-x-2 bottom-2 font-display font-bold text-[11px] leading-tight text-white">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Segmented Sub-tabs */}
      <div className="flex gap-1 p-1 bg-[#EFF1F8] dark:bg-[#182036] border border-[#E3E6F0] dark:border-[#222B45] rounded-xl w-fit overflow-x-auto max-w-full">
        {[
          { id: 'catalog', label: t('Catalogue', 'Catalog') },
          { id: 'workshops', label: t('Ateliers en groupe', 'Workshops') },
          { id: 'portfolio', label: t('Portfolio', 'Portfolio') },
          { id: 'certs', label: t(`Certificats (${certs.length})`, `Certificates (${certs.length})`) },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              subTab === tab.id
                ? 'bg-white dark:bg-[#0E1325] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {showNewTraining && (
        <form onSubmit={(e) => void handleCreateTraining(e)} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-6 space-y-4">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
            {t('Nouvelle formation pratique', 'New practical training')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input required value={trTitle} onChange={(e) => setTrTitle(e.target.value)} placeholder={t('Titre de la formation', 'Training title')} className={inputCls} />
            <select value={trCat} onChange={(e) => setTrCat(e.target.value)} className={inputCls}>
              {PRACTICAL_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{lang === 'en' ? c.labelEn : c.labelFr}</option>
              ))}
            </select>
            <select value={trLevel} onChange={(e) => setTrLevel(e.target.value as TrainingLevel)} className={inputCls}>
              <option value="beginner">{t('Débutant', 'Beginner')}</option>
              <option value="intermediate">{t('Intermédiaire', 'Intermediate')}</option>
              <option value="advanced">{t('Avancé', 'Advanced')}</option>
            </select>
            <select value={trEquip} onChange={(e) => setTrEquip(e.target.value as EquipmentType)} className={inputCls}>
              <option value="phone">{t('Téléphone seul', 'Phone only')}</option>
              <option value="computer">{t('Ordinateur', 'Computer')}</option>
              <option value="instrument">{t('Instrument', 'Instrument')}</option>
              <option value="none">{t('Aucun matériel', 'No equipment')}</option>
            </select>
            <input type="number" min={1000} step={500} value={trPriceFull} onChange={(e) => setTrPriceFull(Number(e.target.value))} placeholder="FCFA" className={`${inputCls} tabular-nums`} />
            <input value={trGoal} onChange={(e) => setTrGoal(e.target.value)} placeholder={t('Objectif final', 'Final goal')} className={inputCls} />
          </div>
          <textarea value={trDesc} onChange={(e) => setTrDesc(e.target.value)} rows={2} placeholder={t('Description courte…', 'Short description…')} className={`w-full ${inputCls}`} />
          <div className="flex items-center gap-2">
            <button type="submit" className="h-10 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer">
              {t('Publier', 'Publish')}
            </button>
            <button type="button" onClick={() => setShowNewTraining(false)} className="h-10 px-4 rounded-xl border border-[#E3E6F0] dark:border-[#222B45] text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              {t('Annuler', 'Cancel')}
            </button>
          </div>
        </form>
      )}

      {subTab === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTrainings.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] p-12 text-center space-y-2">
              <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                {t('Aucune formation publiée dans cette catégorie', 'No trainings in this category yet')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Revenez bientôt ou choisissez une autre catégorie illustrée ci-dessus.', 'Check back soon or pick another visual category above.')}
              </p>
            </div>
          ) : (
            filteredTrainings.map((tr) => {
              const cat = PRACTICAL_CATEGORIES.find((c) => c.id === tr.categoryId) || PRACTICAL_CATEGORIES[0];
              return (
                <div
                  key={tr.id}
                  className="group bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl overflow-hidden flex flex-col vokam-card-lift"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                    <ResilientImage
                      src={getCategoryImage(tr.categoryId)}
                      alt={tr.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {lang === 'en' ? cat.labelEn : cat.labelFr}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {levelLabel(tr.level)}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {equipLabel(tr.equipment)}
                      </p>
                      <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">{tr.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">{tr.description}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t('Objectif :', 'Goal:')}{' '}
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{tr.finalGoal}</span>
                      </p>
                    </div>
                    <div className="space-y-2.5 pt-3 border-t border-[#E3E6F0] dark:border-[#222B45] flex flex-col">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-base font-display font-extrabold text-blue-700 dark:text-violet-300 tabular-nums">
                          {formatFcfa(tr.priceFullXaf, lang)}
                        </p>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {tr.modules.length} {t('modules', 'modules')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedTraining(tr)}
                        className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 dark:border-violet-800 bg-blue-50/70 dark:bg-violet-950/40 text-blue-800 dark:text-violet-200 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-violet-900/50 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        {t('Voir le programme détaillé', 'View full syllabus')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClaimSampleCert(tr)}
                        className="w-full h-10 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {t('Obtenir mon certificat', 'Claim certificate')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'workshops' && (
        <div className="space-y-5">
          {effectiveRole === 'teacher' && (
            <form onSubmit={(e) => void handleCreateWorkshop(e)} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder={t("Titre de l'atelier", 'Workshop title')} className={inputCls} />
              <input type="datetime-local" value={wDate} onChange={(e) => setWDate(e.target.value)} className={inputCls} />
              <input type="number" min={2} max={100} value={wSeats} onChange={(e) => setWSeats(Number(e.target.value))} className={`${inputCls} tabular-nums`} />
              <button type="submit" className="h-10 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer">
                {t('Créer atelier', 'Create workshop')}
              </button>
            </form>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {workshops.length === 0 ? (
              <p className="col-span-full text-center text-sm text-slate-500 dark:text-slate-400 py-10">
                {t('Aucun atelier prévu pour le moment.', 'No workshops scheduled yet.')}
              </p>
            ) : (
              workshops.map((w) => {
                const signed = w.registeredIds.includes(userId);
                const left = Math.max(0, w.maxSeats - w.registeredIds.length);
                return (
                  <div key={w.id} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-5 flex items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-base font-display font-bold text-slate-900 dark:text-white truncate">{w.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>{formatVokamDate(w.dateIso, lang, true)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{left}/{w.maxSeats} {t('places', 'seats')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-blue-700 dark:text-violet-300">{formatFcfa(w.priceXaf, lang)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void toggleWorkshopSignup(w, userId)
                          .then(loadAll)
                          .catch(() =>
                            setNotice(
                              t('Impossible de modifier votre inscription à l’atelier.', 'Could not update workshop signup.')
                            )
                          )
                      }
                      className={`h-10 px-4 rounded-xl text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap transition-colors ${
                        signed
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white'
                      }`}
                    >
                      {signed ? t('Inscrit', 'Joined') : t('S’inscrire', 'Join')}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === 'portfolio' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleCreateProject(e)} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder={t('Titre du projet', 'Project title')} className={inputCls} />
            <select value={pKind} onChange={(e) => setPKind(e.target.value as StudentProject['kind'])} className={inputCls}>
              <option value="code">Code</option>
              <option value="video">{t('Vidéo', 'Video')}</option>
              <option value="image">Image</option>
              <option value="music">{t('Musique', 'Music')}</option>
              <option value="text">{t('Texte', 'Text')}</option>
            </select>
            <input value={pLink} onChange={(e) => setPLink(e.target.value)} placeholder="https://..." className={inputCls} />
            <button type="submit" className="h-10 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer">
              {t('Publier mon projet', 'Publish project')}
            </button>
            <input value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder={t('Description du projet…', 'Project description…')} className={`sm:col-span-2 lg:col-span-4 ${inputCls}`} />
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {projects.map((p) => (
              <div key={p.id} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
                      {p.kind}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {p.studentName}
                    </p>
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">{p.title}</h3>
                  </div>
                  {p.gradeOutOf20 !== null && (
                    <span className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{p.gradeOutOf20}/20</span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{p.description}</p>
                <a
                  href={buildWhatsappUrl('', `${t('Découvrez mon projet Vokam :', 'Check out my Vokam project:')} ${p.title} ${p.linkOrContent}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline pt-1"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {t('Partager sur WhatsApp', 'Share on WhatsApp')}
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'certs' && (
        <div className="space-y-5">
          <div className="rounded-3xl overflow-hidden border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-center gap-2">
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                {t('Preuve vérifiable', 'Verifiable proof')}
              </p>
              <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                {t('Vos certificats Vokam avec code public unique', 'Your Vokam certificates with unique verification code')}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t('Téléchargez l’image haute qualité ou partagez le lien de vérification sur WhatsApp.', 'Download the certificate image or share the verification link on WhatsApp.')}
              </p>
            </div>
            <div className="md:col-span-6 aspect-[16/9] md:aspect-auto md:min-h-[160px] bg-slate-900">
              <ResilientImage
                src={VOKAM_EDITORIAL_IMAGES.certDesk}
                alt={t('Certificat de réussite Vokam', 'Vokam completion certificate')}
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {certs.length === 0 ? (
              <p className="col-span-full text-center text-sm text-slate-500 dark:text-slate-400 py-8">
                {t('Aucun certificat obtenu pour le moment.', 'No certificates earned yet.')}
              </p>
            ) : (
              certs.map((c) => (
                <div key={c.code} className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-mono font-semibold text-violet-700 dark:text-violet-300">{c.code}</p>
                      <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">{c.trainingTitle}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{c.issuedDateIso} · {c.status}</p>
                    </div>
                    <Award className="w-6 h-6 text-blue-700 dark:text-violet-400 shrink-0" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => downloadCertificatePng(c, lang)}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      {t('Télécharger PNG', 'Download PNG')}
                    </button>
                    <a
                      href={buildWhatsappUrl('', `${t('Vérifier mon certificat Vokam :', 'Verify my Vokam certificate:')} ${buildCertificateVerifyLink(c.code)}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 text-xs font-semibold"
                    >
                      <Share2 className="w-4 h-4" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {selectedTraining && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedTraining.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTraining(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                  {levelLabel(selectedTraining.level)} · {equipLabel(selectedTraining.equipment)} · {selectedTraining.teacherName}
                </p>
                <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  {selectedTraining.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t('Fermer', 'Close')}
                onClick={() => setSelectedTraining(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedTraining.description}
            </p>

            <div className="rounded-xl bg-blue-50/70 dark:bg-violet-950/30 border border-blue-200/70 dark:border-violet-800/50 p-3.5 text-xs text-blue-900 dark:text-violet-200">
              <strong>{t('Objectif final :', 'Final goal:')}</strong> {selectedTraining.finalGoal}
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('Programme détaillé des modules', 'Detailed module syllabus')}
              </h4>
              {selectedTraining.modules.map((mod, idx) => (
                <div
                  key={mod.id}
                  className="rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] p-4 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {lang === 'en' ? mod.titleEn : mod.titleFr}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {mod.durationMin} min
                    </span>
                  </div>
                  {mod.objective && (
                    <p className="text-xs font-medium text-blue-700 dark:text-violet-300">
                      {t(`Objectif ${idx + 1} :`, `Goal ${idx + 1}:`)} {mod.objective}
                    </p>
                  )}
                  {mod.content && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {mod.content}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E3E6F0] dark:border-[#222B45]">
              <div>
                <p className="text-lg font-display font-extrabold text-blue-700 dark:text-violet-300 tabular-nums">
                  {formatFcfa(selectedTraining.priceFullXaf, lang)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('Ou par séance :', 'Or per session:')} {formatFcfa(selectedTraining.priceSessionXaf, lang)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTraining(null)}
                  className="px-4 h-10 rounded-xl border border-[#E3E6F0] dark:border-[#222B45] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t('Fermer', 'Close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedTraining;
                    setSelectedTraining(null);
                    void handleClaimSampleCert(target);
                  }}
                  className="px-4 h-10 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {t('Obtenir mon certificat', 'Claim certificate')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
