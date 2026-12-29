import type { PracticalTraining } from '../types/vokam';

export interface StarterTutoringCourse {
  id: string;
  subject: string;
  classLevel: string;
  system: 'francophone' | 'anglophone' | 'bilingual';
  titleFr: string;
  titleEn: string;
  summaryFr: string;
  summaryEn: string;
  rateXaf: number;
  modulesFr: Array<{ title: string; durationMin: number; detail: string }>;
  modulesEn: Array<{ title: string; durationMin: number; detail: string }>;
}

/**
 * Explicit built-in courses so clicking "Explorer le parcours" always opens
 * concrete, developed lessons right after Google Sign-In.
 */
export const STARTER_PRACTICAL_COURSES: PracticalTraining[] = [
  {
    id: 'starter-web-mobile',
    categoryId: 'coding',
    title: 'Créer son premier site web & portfolio sur téléphone ou PC',
    description:
      'Apprenez HTML, CSS et la mise en ligne pas à pas pour publier un site vitrine professionnel lisible sur mobile et ordinateur.',
    level: 'beginner',
    ageRange: '13+',
    language: 'bilingual',
    priceSessionXaf: 2500,
    priceFullXaf: 15000,
    equipment: 'phone',
    finalGoal: 'Publier un portfolio personnel responsive avec formulaire de contact.',
    teacherId: 'vokam-pedagogy',
    teacherName: 'Équipe pédagogique Vokam',
    modules: [
      {
        id: 'web-m1',
        titleFr: 'Module 1 : Structure HTML sémantique et accessibilité',
        titleEn: 'Module 1: Semantic HTML structure and accessibility',
        durationMin: 45,
        objective: 'Organiser les titres, sections, images et liens d’une page claire.',
        content:
          'Exercices guidés : créer la page d’accueil (header, hero, à propos, contact), ajouter les textes alternatifs et tester l’affichage sur écran 375px.',
      },
      {
        id: 'web-m2',
        titleFr: 'Module 2 : Design responsive avec Flexbox & CSS Grid',
        titleEn: 'Module 2: Responsive design with Flexbox & CSS Grid',
        durationMin: 60,
        objective: 'Construire une mise en page élégante sur téléphone, tablette et desktop.',
        content:
          'Palette de couleurs cohérente, typographie lisible, cartes alignées et bouton d’appel à l’action sans débordement horizontal.',
      },
      {
        id: 'web-m3',
        titleFr: 'Module 3 : Mini-interactivité & mise en ligne',
        titleEn: 'Module 3: Light interactivity & publishing',
        durationMin: 60,
        objective: 'Ajouter un menu mobile fonctionnel et partager son lien public.',
        content:
          'JavaScript de base (événements clic, validation simple du formulaire) et vérification finale avant remise au portfolio Vokam.',
      },
    ],
    enrolledCount: 0,
    isFeatured: true,
    isHidden: false,
  },
  {
    id: 'starter-video-smartphone',
    categoryId: 'video',
    title: 'Montage vidéo professionnel avec smartphone',
    description:
      'Tourner proprement, couper au bon rythme, ajouter des sous-titres dynamiques et exporter en HD pour les réseaux ou les cours.',
    level: 'beginner',
    ageRange: '12+',
    language: 'fr',
    priceSessionXaf: 2000,
    priceFullXaf: 12000,
    equipment: 'phone',
    finalGoal: 'Monter et livrer une capsule vidéo de 60 secondes prête à publier.',
    teacherId: 'vokam-pedagogy',
    teacherName: 'Équipe pédagogique Vokam',
    modules: [
      {
        id: 'vid-m1',
        titleFr: 'Module 1 : Cadrage, lumière naturelle et son clair',
        titleEn: 'Module 1: Framing, natural light and clean audio',
        durationMin: 40,
        objective: 'Obtenir une image nette et une voix compréhensible sans matériel cher.',
        content:
          'Règle des tiers, exposition verrouillée, micro-cravate ou astuce d’enregistrement au calme.',
      },
      {
        id: 'vid-m2',
        titleFr: 'Module 2 : Rythme, coupes franches et sous-titres',
        titleEn: 'Module 2: Pacing, clean cuts and subtitles',
        durationMin: 55,
        objective: 'Capter l’attention dès les 3 premières secondes et garder un rythme fluide.',
        content:
          'Supprimer les temps morts, insérer des plans de coupe, calibrer la taille et le contraste des sous-titres.',
      },
      {
        id: 'vid-m3',
        titleFr: 'Module 3 : Étalonnage léger, musique libre & export',
        titleEn: 'Module 3: Light color grading, music & export',
        durationMin: 45,
        objective: 'Exporter en 1080p sans perte et au bon ratio (9:16 ou 16:9).',
        content:
          'Réglage du volume voix/musique, vérification sur téléphone et rendu final commenté.',
      },
    ],
    enrolledCount: 0,
    isFeatured: true,
    isHidden: false,
  },
  {
    id: 'starter-excel-data',
    categoryId: 'office',
    title: 'Bureautique, Excel & tableaux de gestion pratiques',
    description:
      'Maîtrisez les formules essentielles, la gestion de budget et les rapports clairs pour l’école, l’entreprise ou un commerce.',
    level: 'beginner',
    ageRange: '14+',
    language: 'bilingual',
    priceSessionXaf: 2500,
    priceFullXaf: 14000,
    equipment: 'computer',
    finalGoal: 'Concevoir un tableau de suivi des ventes et dépenses automatisé.',
    teacherId: 'vokam-pedagogy',
    teacherName: 'Équipe pédagogique Vokam',
    modules: [
      {
        id: 'xls-m1',
        titleFr: 'Module 1 : Structurer un classeur propre',
        titleEn: 'Module 1: Building a clean workbook',
        durationMin: 40,
        objective: 'Séparer saisies, calculs et synthèse visuelle sans erreur de mise en forme.',
        content: 'Formats monétaires FCFA, dates normalisées, filtres et figer les volets.',
      },
      {
        id: 'xls-m2',
        titleFr: 'Module 2 : Formules incontournables (SOMME.SI, SI, RECHERCHEV)',
        titleEn: 'Module 2: Essential formulas (SUMIF, IF, VLOOKUP)',
        durationMin: 60,
        objective: 'Automatiser les totaux, remises et alertes de stock faible.',
        content: 'Cas pratique : boutique scolaire ou caisse de répétitions avec bilan mensuel.',
      },
      {
        id: 'xls-m3',
        titleFr: 'Module 3 : Graphiques lisibles et rapport PDF',
        titleEn: 'Module 3: Clear charts and PDF reporting',
        durationMin: 50,
        objective: 'Présenter des chiffres compréhensibles en 10 secondes à un responsable ou parent.',
        content: 'Histogrammes, courbes de progression et export prêt à imprimer.',
      },
    ],
    enrolledCount: 0,
    isFeatured: true,
    isHidden: false,
  },
  {
    id: 'starter-design-canva',
    categoryId: 'design',
    title: 'Design graphique & affiches lisibles (Canva / Figma)',
    description:
      'Apprenez la hiérarchie visuelle, le choix des couleurs et la typographie pour créer des affiches, CV et flyers professionnels.',
    level: 'beginner',
    ageRange: '12+',
    language: 'fr',
    priceSessionXaf: 2000,
    priceFullXaf: 12000,
    equipment: 'phone',
    finalGoal: 'Produire un kit visuel complet : affiche événementielle + CV moderne.',
    teacherId: 'vokam-pedagogy',
    teacherName: 'Équipe pédagogique Vokam',
    modules: [
      {
        id: 'des-m1',
        titleFr: 'Module 1 : Hiérarchie visuelle & alignement',
        titleEn: 'Module 1: Visual hierarchy & alignment',
        durationMin: 40,
        objective: 'Guider le regard du lecteur du titre principal jusqu’au contact.',
        content: 'Grilles simples, marges respirantes et réduction du bruit graphique.',
      },
      {
        id: 'des-m2',
        titleFr: 'Module 2 : Couleurs harmonieuses et typographie',
        titleEn: 'Module 2: Color harmony and typography',
        durationMin: 45,
        objective: 'Choisir au maximum deux polices et un contraste lisible sur mobile.',
        content: 'Exercices de refonte d’une affiche scolaire et d’une carte de visite.',
      },
      {
        id: 'des-m3',
        titleFr: 'Module 3 : Déclinaisons print et WhatsApp',
        titleEn: 'Module 3: Print and WhatsApp adaptations',
        durationMin: 45,
        objective: 'Exporter sans pixelisation pour impression A4 et statut WhatsApp.',
        content: 'Contrôle final et présentation devant le groupe.',
      },
    ],
    enrolledCount: 0,
    isFeatured: false,
    isHidden: false,
  },
  {
    id: 'starter-english-speaking',
    categoryId: 'languages',
    title: 'Anglais pratique à l’oral — confiance & entretiens',
    description:
      'Sessions axées sur la parole réelle : se présenter, poser des questions, suivre un cours anglophone et réussir un entretien.',
    level: 'beginner',
    ageRange: '11+',
    language: 'bilingual',
    priceSessionXaf: 2000,
    priceFullXaf: 13000,
    equipment: 'none',
    finalGoal: 'Tenir une conversation fluide de 5 minutes sur son parcours et ses projets.',
    teacherId: 'vokam-pedagogy',
    teacherName: 'Équipe pédagogique Vokam',
    modules: [
      {
        id: 'eng-m1',
        titleFr: 'Module 1 : Se présenter & vocabulaire du quotidien',
        titleEn: 'Module 1: Introductions & everyday vocabulary',
        durationMin: 40,
        objective: 'Parler de ses études, objectifs et centres d’intérêt avec assurance.',
        content: 'Jeux de rôle enregistrés et correction douce de la prononciation.',
      },
      {
        id: 'eng-m2',
        titleFr: 'Module 2 : Compréhension orale & prises de parole',
        titleEn: 'Module 2: Listening & structured speaking',
        durationMin: 50,
        objective: 'Répondre sans bloquer et reformuler une question poliment.',
        content: 'Dialogues courts (école, voyage, travail) et expressions clés.',
      },
      {
        id: 'eng-m3',
        titleFr: 'Module 3 : Simulation d’oral ou d’entretien',
        titleEn: 'Module 3: Mock oral or interview',
        durationMin: 45,
        objective: 'Passer une simulation complète avec grille de progrès personnalisée.',
        content: 'Feedback détaillé et plan d’entraînement hebdomadaire.',
      },
    ],
    enrolledCount: 0,
    isFeatured: false,
    isHidden: false,
  },
  {
    id: 'starter-entrepreneurship',
    categoryId: 'business',
    title: 'Lancer et gérer une petite activité rentable',
    description:
      'Validez une idée, calculez vos coûts et prix de vente en FCFA, attirez vos premiers clients et suivez votre trésorerie.',
    level: 'intermediate',
    ageRange: '16+',
    language: 'fr',
    priceSessionXaf: 3000,
    priceFullXaf: 18000,
    equipment: 'phone',
    finalGoal: 'Présenter un plan d’action commercial simple et un prévisionnel sur 90 jours.',
    teacherId: 'vokam-pedagogy',
    teacherName: 'Équipe pédagogique Vokam',
    modules: [
      {
        id: 'biz-m1',
        titleFr: 'Module 1 : Trouver un besoin réel et tester son offre',
        titleEn: 'Module 1: Validate a real need and offer',
        durationMin: 50,
        objective: 'Décrire clairement son client cible et sa proposition de valeur.',
        content: 'Mini-enquête terrain de 5 entretiens et définition d’une offre pilote.',
      },
      {
        id: 'biz-m2',
        titleFr: 'Module 2 : Fixer son prix et tenir une caisse fiable',
        titleEn: 'Module 2: Pricing and reliable bookkeeping',
        durationMin: 60,
        objective: 'Distinguer chiffre d’affaires, charges et bénéfice réel chaque semaine.',
        content: 'Calcul du seuil de rentabilité et modèle de suivi sur téléphone.',
      },
      {
        id: 'biz-m3',
        titleFr: 'Module 3 : Vendre avec éthique et fidéliser sur WhatsApp',
        titleEn: 'Module 3: Ethical selling and WhatsApp retention',
        durationMin: 50,
        objective: 'Structurer un message client clair, gérer les objections et relancer.',
        content: 'Scénarios pratiques et plan d’action 90 jours.',
      },
    ],
    enrolledCount: 0,
    isFeatured: false,
    isHidden: false,
  },
];

export const STARTER_TUTORING_COURSES: StarterTutoringCourse[] = [
  {
    id: 'tut-math-3e',
    subject: 'Mathématiques',
    classLevel: '3e / Form 4',
    system: 'bilingual',
    titleFr: 'Algèbre, fonctions linéaires & géométrie du BEPC',
    titleEn: 'Algebra, linear functions & exam geometry',
    summaryFr: 'Méthode pas à pas sur les équations, Thalès, Pythagore et les sujets corrigés des 5 dernières années.',
    summaryEn: 'Step-by-step mastery of equations, Thales, Pythagoras and the last 5 years of past papers.',
    rateXaf: 2000,
    modulesFr: [
      { title: 'Calcul littéral & équations', durationMin: 60, detail: 'Développement, factorisation, équations produit nul.' },
      { title: 'Thalès, Pythagore & trigonométrie', durationMin: 60, detail: 'Rédaction rigoureuse des démonstrations exigées à l’examen.' },
      { title: 'Sujet blanc chronométré & correction', durationMin: 60, detail: 'Gestion du temps et correction individuelle des erreurs fréquentes.' },
    ],
    modulesEn: [
      { title: 'Algebra & equations', durationMin: 60, detail: 'Expanding, factoring and solving linear equations.' },
      { title: 'Geometry & trigonometry', durationMin: 60, detail: 'Clear proof structure for official marking schemes.' },
      { title: 'Timed mock paper & review', durationMin: 60, detail: 'Time management and targeted feedback on weak spots.' },
    ],
  },
  {
    id: 'tut-physics-tle',
    subject: 'Physique-Chimie',
    classLevel: 'Terminale / Upper Sixth',
    system: 'bilingual',
    titleFr: 'Mécanique, électricité & réactions acide-base',
    titleEn: 'Mechanics, circuits & acid-base chemistry',
    summaryFr: 'Schémas clairs, exercices progressifs et méthode de rédaction pour viser 16/20 au Bac ou GCE A-Level.',
    summaryEn: 'Clear diagrams, graded exercises and structured answers for Bac or GCE A-Level excellence.',
    rateXaf: 2500,
    modulesFr: [
      { title: 'Lois de Newton & mouvements', durationMin: 60, detail: 'Bilan des forces, projection sur les axes et énergie.' },
      { title: 'Dipôles RC, RL & oscillations', durationMin: 60, detail: 'Lecture de courbes et calculs d’intensité.' },
      { title: 'Cinétique chimique & pH', durationMin: 60, detail: 'Équations bilan, dosages et exercices type examen.' },
    ],
    modulesEn: [
      { title: 'Newton laws & kinematics', durationMin: 60, detail: 'Force diagrams, projections and energy conservation.' },
      { title: 'RC/RL circuits & waves', durationMin: 60, detail: 'Graph interpretation and circuit analysis.' },
      { title: 'Reaction kinetics & pH', durationMin: 60, detail: 'Balanced equations, titrations and exam drills.' },
    ],
  },
  {
    id: 'tut-french-method',
    subject: 'Français',
    classLevel: 'Seconde → Terminale',
    system: 'francophone',
    titleFr: 'Dissertation, contraction de texte & orthographe',
    titleEn: 'Essay writing, summary & grammar mastery',
    summaryFr: 'Construire un plan solide, argumenter avec des exemples précis et éliminer les fautes récurrentes.',
    summaryEn: 'Build strong essay outlines, precise arguments and eliminate recurring grammar errors.',
    rateXaf: 2000,
    modulesFr: [
      { title: 'Analyser le sujet & problématiser', durationMin: 50, detail: 'Éviter le hors-sujet et bâtir une introduction rigoureuse.' },
      { title: 'Rédiger un paragraphe argumenté', durationMin: 60, detail: 'Connecteurs logiques, citations et transitions propres.' },
      { title: 'Relecture & correction ciblée', durationMin: 45, detail: 'Checklist orthographe et accords pour gagner 3 à 4 points.' },
    ],
    modulesEn: [
      { title: 'Prompt analysis & thesis', durationMin: 50, detail: 'Avoiding off-topic writing with a focused introduction.' },
      { title: 'Structured argument paragraphs', durationMin: 60, detail: 'Clear transitions, evidence and precise phrasing.' },
      { title: 'Proofreading checklist', durationMin: 45, detail: 'Practical grammar review to gain extra marks.' },
    ],
  },
  {
    id: 'tut-english-gce',
    subject: 'English Language',
    classLevel: 'Form 3 → Form 5',
    system: 'anglophone',
    titleFr: 'GCE O-Level English : compréhension & rédaction',
    titleEn: 'GCE O-Level English: comprehension & essays',
    summaryFr: 'Techniques rapides de lecture, grammaire d’examen et rédaction structurée de lettres et essais.',
    summaryEn: 'Fast reading strategies, exam grammar accuracy and clear formal/narrative essay structure.',
    rateXaf: 2000,
    modulesFr: [
      { title: 'Stratégies de compréhension', durationMin: 45, detail: 'Repérer les réponses clés sans recopier de longs passages.' },
      { title: 'Essais narratifs & formels', durationMin: 60, detail: 'Structure en 5 paragraphes et vocabulaire précis.' },
      { title: 'Sujet blanc GCE corrigé', durationMin: 60, detail: 'Correction complète selon le barème officiel.' },
    ],
    modulesEn: [
      { title: 'Reading comprehension tactics', durationMin: 45, detail: 'Answering accurately in your own words under time pressure.' },
      { title: 'Narrative & formal essays', durationMin: 60, detail: '5-paragraph structure, tone and vivid vocabulary.' },
      { title: 'Marked GCE mock paper', durationMin: 60, detail: 'Full walkthrough based on the marking rubric.' },
    ],
  },
];

export function mergeWithStarterTrainings(firestoreTrainings: PracticalTraining[]): PracticalTraining[] {
  const existingIds = new Set(firestoreTrainings.map((t) => t.id));
  const missingStarters = STARTER_PRACTICAL_COURSES.filter((s) => !existingIds.has(s.id));
  return [...firestoreTrainings, ...missingStarters];
}
