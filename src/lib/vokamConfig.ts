import type { AppLanguage } from '../contexts/LanguageContext';

export const VOKAM_BRAND = {
  name: 'Vokam',
  supportPhone: '+237 690 37 64 52',
  supportWhatsappDigits: '237690376452',
  slogan: {
    fr: 'Même sans internet, le cours continue, et vous ne payez que le temps enseigné.',
    en: 'Even without internet, the lesson goes on, and you only pay for the time actually taught.',
  },
  heroLine: {
    fr: "Les autres s'arrêtent quand internet s'arrête. Vokam continue par appel.",
    en: 'Others stop when the internet stops. Vokam continues by phone call.',
  },
  aiDisclaimer: {
    fr: "L'assistant peut se tromper, vérifie avec ton professeur.",
    en: 'The assistant can make mistakes, check with your teacher.',
  },
  pauseTitle: {
    fr: 'Cours en pause, connexion perdue',
    en: 'Lesson paused, connection lost',
  },
  callContinuityTitle: {
    fr: 'Internet coupé, on continue par appel',
    en: 'Internet lost, we continue by phone call',
  },
} as const;

export type LearningPillar = 'tutoring' | 'training' | 'concours';
export type EducationSystem = 'francophone' | 'anglophone';
export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';
export type EquipmentType = 'phone' | 'computer' | 'instrument' | 'none';

export interface VokamCategory {
  id: string;
  labelFr: string;
  labelEn: string;
  color: string; // Tailwind color token key
  bgClass: string;
  textClass: string;
  borderClass: string;
  iconKey: string;
}

export const PRACTICAL_CATEGORIES: VokamCategory[] = [
  {
    id: 'coding',
    labelFr: 'Programmation',
    labelEn: 'Programming',
    color: 'blue',
    bgClass: 'bg-blue-50 dark:bg-blue-950/50',
    textClass: 'text-blue-700 dark:text-blue-300',
    borderClass: 'border-blue-200 dark:border-blue-800',
    iconKey: 'code',
  },
  {
    id: 'ai',
    labelFr: 'Intelligence artificielle',
    labelEn: 'Artificial Intelligence',
    color: 'violet',
    bgClass: 'bg-violet-50 dark:bg-violet-950/50',
    textClass: 'text-violet-700 dark:text-violet-300',
    borderClass: 'border-violet-200 dark:border-violet-800',
    iconKey: 'sparkles',
  },
  {
    id: 'editing',
    labelFr: 'Montage et création',
    labelEn: 'Video & Creation',
    color: 'fuchsia',
    bgClass: 'bg-fuchsia-50 dark:bg-fuchsia-950/50',
    textClass: 'text-fuchsia-700 dark:text-fuchsia-300',
    borderClass: 'border-fuchsia-200 dark:border-fuchsia-800',
    iconKey: 'film',
  },
  {
    id: 'music',
    labelFr: 'Musique',
    labelEn: 'Music',
    color: 'amber',
    bgClass: 'bg-amber-50 dark:bg-amber-950/50',
    textClass: 'text-amber-700 dark:text-amber-300',
    borderClass: 'border-amber-200 dark:border-amber-800',
    iconKey: 'music',
  },
  {
    id: 'books',
    labelFr: 'Livres et écriture',
    labelEn: 'Books & Writing',
    color: 'emerald',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/50',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-200 dark:border-emerald-800',
    iconKey: 'book',
  },
  {
    id: 'languages',
    labelFr: 'Langues',
    labelEn: 'Languages',
    color: 'indigo',
    bgClass: 'bg-indigo-50 dark:bg-indigo-950/50',
    textClass: 'text-indigo-700 dark:text-indigo-300',
    borderClass: 'border-indigo-200 dark:border-indigo-800',
    iconKey: 'globe',
  },
  {
    id: 'office',
    labelFr: 'Bureautique et travail',
    labelEn: 'Office & Work Skills',
    color: 'sky',
    bgClass: 'bg-sky-50 dark:bg-sky-950/50',
    textClass: 'text-sky-700 dark:text-sky-300',
    borderClass: 'border-sky-200 dark:border-sky-800',
    iconKey: 'briefcase',
  },
  {
    id: 'other',
    labelFr: 'Autre libre',
    labelEn: 'Other (custom)',
    color: 'slate',
    bgClass: 'bg-slate-100 dark:bg-slate-800',
    textClass: 'text-slate-700 dark:text-slate-300',
    borderClass: 'border-slate-200 dark:border-slate-700',
    iconKey: 'layers',
  },
];

export const FRANCOPHONE_CLASSES = [
  'SIL',
  'CP',
  'CE1',
  'CE2',
  'CM1',
  'CM2',
  '6e',
  '5e',
  '4e',
  '3e',
  '2nde A',
  '2nde C',
  '2nde TI',
  '1ère A',
  '1ère C',
  '1ère D',
  '1ère TI',
  'Terminale A',
  'Terminale C',
  'Terminale D',
  'Terminale TI',
] as const;

export const FRANCOPHONE_EXAMS = ['CEP', 'BEPC', 'Probatoire', 'Baccalauréat'] as const;

export const ANGLOPHONE_CLASSES = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Form 1',
  'Form 2',
  'Form 3',
  'Form 4',
  'Form 5',
  'Lower Sixth',
  'Upper Sixth',
] as const;

export const ANGLOPHONE_EXAMS = ['FSLC', 'GCE Ordinary Level', 'GCE Advanced Level'] as const;

export const TUTORING_SUBJECTS = [
  { id: 'math', fr: 'Mathématiques', en: 'Mathematics' },
  { id: 'physics', fr: 'Physique-Chimie', en: 'Physics & Chemistry' },
  { id: 'french', fr: 'Français', en: 'French' },
  { id: 'english', fr: 'Anglais', en: 'English' },
  { id: 'svt', fr: 'SVT / Biologie', en: 'Biology' },
  { id: 'info', fr: 'Informatique', en: 'Computer Science' },
  { id: 'philo', fr: 'Philosophie', en: 'Philosophy' },
  { id: 'histgeo', fr: 'Histoire-Géographie', en: 'History & Geography' },
  { id: 'eco', fr: 'Économie & Gestion', en: 'Economics' },
] as const;

export interface DefaultConcoursItem {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  countryFr: string;
  countryEn: string;
  subjectsFr: string[];
  subjectsEn: string[];
  defaultDateIso: string;
}

export const DEFAULT_CONCOURS_LIST: DefaultConcoursItem[] = [
  {
    id: 'enam',
    code: 'ENAM',
    nameFr: 'ENAM (École Nationale d’Administration et de Magistrature)',
    nameEn: 'ENAM (National School of Administration & Magistracy)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Culture générale', 'Droit public', 'Économie', 'Langues'],
    subjectsEn: ['General Knowledge', 'Public Law', 'Economics', 'Languages'],
    defaultDateIso: '2027-07-15',
  },
  {
    id: 'ens-yaounde',
    code: 'ENS Yaoundé',
    nameFr: 'ENS de Yaoundé',
    nameEn: 'ENS Yaoundé (Higher Teacher Training)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Matière de spécialité', 'Culture générale', 'Langue'],
    subjectsEn: ['Major Subject', 'General Knowledge', 'Language'],
    defaultDateIso: '2027-08-20',
  },
  {
    id: 'ens-bambili',
    code: 'ENS Bambili',
    nameFr: 'ENS de Bambili',
    nameEn: 'ENS Bambili (Higher Teacher Training)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Major Paper', 'General Knowledge', 'Bilingual Test'],
    subjectsEn: ['Major Paper', 'General Knowledge', 'Bilingual Test'],
    defaultDateIso: '2027-08-25',
  },
  {
    id: 'polytech-yde',
    code: 'Polytechnique Yaoundé',
    nameFr: 'École Nationale Supérieure Polytechnique de Yaoundé (ENSPY)',
    nameEn: 'National Advanced School of Engineering Yaoundé (ENSPY)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Mathématiques', 'Physique', 'Informatique', 'Français / Anglais'],
    subjectsEn: ['Mathematics', 'Physics', 'Computer Science', 'French / English'],
    defaultDateIso: '2027-07-10',
  },
  {
    id: 'fmsb',
    code: 'FMSB Médecine',
    nameFr: 'FMSB — Médecine, Pharmacie & Odontostomatologie',
    nameEn: 'FMSB — Medicine, Pharmacy & Dentistry',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Biologie', 'Chimie', 'Physique', 'Culture générale'],
    subjectsEn: ['Biology', 'Chemistry', 'Physics', 'General Knowledge'],
    defaultDateIso: '2027-09-05',
  },
  {
    id: 'essec',
    code: 'ESSEC Douala',
    nameFr: 'ESSEC de Douala',
    nameEn: 'ESSEC Douala (Business School)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Mathématiques appliquées', 'Logique & Gestion', 'Culture générale', 'Langues'],
    subjectsEn: ['Applied Math', 'Logic & Management', 'General Knowledge', 'Languages'],
    defaultDateIso: '2027-08-12',
  },
  {
    id: 'iut',
    code: 'IUT',
    nameFr: 'IUT (Instituts Universitaires de Technologie)',
    nameEn: 'IUT (University Institutes of Technology)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Mathématiques', 'Physique / Technologie', 'Informatique'],
    subjectsEn: ['Mathematics', 'Physics / Technology', 'Computer Science'],
    defaultDateIso: '2027-08-28',
  },
  {
    id: 'enset',
    code: 'ENSET',
    nameFr: 'ENSET (Douala / Ebolowa / Bambili)',
    nameEn: 'ENSET (Technical Teacher Training)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Spécialité technique', 'Mathématiques', 'Langue'],
    subjectsEn: ['Technical Specialty', 'Mathematics', 'Language'],
    defaultDateIso: '2027-08-18',
  },
  {
    id: 'eaux-forets',
    code: 'Eaux & Forêts',
    nameFr: 'Eaux, Forêts et Chasse (ENEF)',
    nameEn: 'Water, Forestry & Wildlife (ENEF)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Biologie', 'Mathématiques', 'Culture générale', 'Épreuves physiques'],
    subjectsEn: ['Biology', 'Mathematics', 'General Knowledge', 'Physical Test'],
    defaultDateIso: '2027-06-30',
  },
  {
    id: 'gendarmerie',
    code: 'Gendarmerie',
    nameFr: 'Gendarmerie nationale',
    nameEn: 'National Gendarmerie',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Culture générale', 'Français / Anglais', 'Test psychotechnique', 'Sport'],
    subjectsEn: ['General Knowledge', 'French / English', 'Psychometric Test', 'Sport'],
    defaultDateIso: '2027-06-15',
  },
  {
    id: 'police',
    code: 'Police',
    nameFr: 'Sûreté nationale (Police)',
    nameEn: 'National Police (DGSN)',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Culture générale', 'Droit & Civisme', 'Langues', 'Épreuve sportive'],
    subjectsEn: ['General Knowledge', 'Law & Civics', 'Languages', 'Physical Test'],
    defaultDateIso: '2027-07-02',
  },
  {
    id: 'fonction-publique',
    code: 'Fonction publique',
    nameFr: 'Concours directs de la Fonction publique',
    nameEn: 'Direct Civil Service Exams',
    countryFr: 'Cameroun',
    countryEn: 'Cameroon',
    subjectsFr: ['Culture générale', 'Langue', 'Spécialité'],
    subjectsEn: ['General Knowledge', 'Language', 'Specialty'],
    defaultDateIso: '2027-09-15',
  },
  {
    id: 'bourses',
    code: 'Bourses',
    nameFr: 'Bourses nationales & internationales',
    nameEn: 'National & International Scholarships',
    countryFr: 'International',
    countryEn: 'International',
    subjectsFr: ['Lettre de motivation', 'Entretien oral', 'Tests de langue', 'Logique'],
    subjectsEn: ['Statement of Purpose', 'Oral Interview', 'Language Tests', 'Logic'],
    defaultDateIso: '2027-05-30',
  },
];

export const CAMEROON_CITIES = [
  'Yaoundé',
  'Douala',
  'Bafoussam',
  'Garoua',
  'Maroua',
  'Bamenda',
  'Buea',
  'Ngaoundéré',
  'Bertoua',
  'Ebolowa',
  'Kribi',
  'Limbe',
  'En ligne / Online',
] as const;

export function formatFcfa(amount: number, lang: AppLanguage = 'fr'): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  const formatted = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'fr-FR').format(safe);
  return `${formatted} FCFA`;
}

export function formatVokamDate(
  value: number | string | Date,
  lang: AppLanguage = 'fr',
  withTime = false
): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(d);
}

export function formatTimeOnly(value: number | string | Date, lang: AppLanguage = 'fr'): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function normalizePhoneForWhatsapp(raw: string): string {
  const digits = (raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.length === 9 && digits.startsWith('6')) return `237${digits}`;
  return digits;
}

export function buildWhatsappUrl(phoneRaw: string, message: string): string {
  const digits = normalizePhoneForWhatsapp(phoneRaw);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function getDaysRemaining(dateIso: string): number {
  const target = new Date(dateIso).getTime();
  if (Number.isNaN(target)) return 0;
  const diff = target - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function isValidWhatsappPhone(raw: string): boolean {
  const digits = normalizePhoneForWhatsapp(raw);
  return digits.length >= 9 && digits.length <= 15;
}
