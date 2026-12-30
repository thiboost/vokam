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
  {
    id: 'tut-math-tle-analyse',
    subject: 'Mathématiques',
    classLevel: 'Première / Terminale',
    system: 'bilingual',
    titleFr: 'Dérivées, limites, logarithmes & probabilités',
    titleEn: 'Derivatives, limits, logarithms & probability',
    summaryFr: 'Acquérir de vrais automatismes d’analyse et réussir les problèmes de type Bac C/D ou GCE A-Level.',
    summaryEn: 'Build strong calculus habits and solve full Bac or GCE A-Level problems with confidence.',
    rateXaf: 2500,
    modulesFr: [
      { title: 'Limites & continuité', durationMin: 60, detail: 'Formes indéterminées, asymptotes et théorème des valeurs intermédiaires.' },
      { title: 'Dérivation & variations', durationMin: 60, detail: 'Tableau de variations complet, tangentes et optimisation.' },
      { title: 'Probabilités conditionnelles', durationMin: 60, detail: 'Arbres pondérés, formule de Bayes et exercices corrigés.' },
    ],
    modulesEn: [
      { title: 'Limits & continuity', durationMin: 60, detail: 'Indeterminate forms, asymptotes and intermediate value theorem.' },
      { title: 'Differentiation & curves', durationMin: 60, detail: 'Turning points, tangents and curve sketching.' },
      { title: 'Conditional probability', durationMin: 60, detail: 'Probability trees, Bayes rule and exam problems.' },
    ],
  },
  {
    id: 'tut-physics-optique-ondes',
    subject: 'Physique-Chimie',
    classLevel: 'Seconde → Terminale',
    system: 'bilingual',
    titleFr: 'Optique géométrique, ondes mécaniques & électricité',
    titleEn: 'Geometric optics, mechanical waves & circuits',
    summaryFr: 'Comprendre visuellement les lentilles, la loi d’Ohm, les circuits série/parallèle et la propagation des ondes.',
    summaryEn: 'Visualize lenses, Ohm’s law, series/parallel circuits and wave propagation step by step.',
    rateXaf: 2000,
    modulesFr: [
      { title: 'Loi d’Ohm & puissance électrique', durationMin: 50, detail: 'Résistances équivalentes, intensité, tension et sécurité.' },
      { title: 'Lentilles convergentes & images', durationMin: 60, detail: 'Relations de conjugaison et constructions géométriques propres.' },
      { title: 'Ondes, fréquence & longueur d’onde', durationMin: 55, detail: 'Calculs rapides v = λ·f et interprétation de graphes.' },
    ],
    modulesEn: [
      { title: 'Ohm’s law & electric power', durationMin: 50, detail: 'Equivalent resistance, current, voltage and circuit safety.' },
      { title: 'Convex lenses & ray diagrams', durationMin: 60, detail: 'Lens equation and accurate ray sketching.' },
      { title: 'Waves, frequency & wavelength', durationMin: 55, detail: 'Quick v = fλ drills and graph reading.' },
    ],
  },
  {
    id: 'tut-prog-python-base',
    subject: 'Programmation',
    classLevel: 'Débutant → Intermédiaire',
    system: 'bilingual',
    titleFr: 'Python & Algorithmique : démarrer en confiance',
    titleEn: 'Python & Algorithms: start coding with confidence',
    summaryFr: 'Variables, conditions, boucles, fonctions et mini-projets concrets dès la première séance.',
    summaryEn: 'Variables, conditionals, loops, functions and practical mini-projects from day one.',
    rateXaf: 2000,
    modulesFr: [
      { title: 'Variables, conditions & logique', durationMin: 60, detail: 'Écrire ses premiers programmes interactifs sans blocage.' },
      { title: 'Boucles, listes & dictionnaires', durationMin: 60, detail: 'Automatiser des calculs et gérer des données simples.' },
      { title: 'Fonctions & mini-projet quiz', durationMin: 60, detail: 'Créer un vrai jeu de questions-réponses en Python.' },
    ],
    modulesEn: [
      { title: 'Variables, conditionals & logic', durationMin: 60, detail: 'Write interactive starter programs cleanly.' },
      { title: 'Loops, lists & dictionaries', durationMin: 60, detail: 'Automate calculations and organize real data.' },
      { title: 'Functions & mini quiz app', durationMin: 60, detail: 'Build a complete working Q&A app in Python.' },
    ],
  },
  {
    id: 'tut-prog-js-react',
    subject: 'Programmation',
    classLevel: 'Intermédiaire',
    system: 'bilingual',
    titleFr: 'JavaScript moderne & interfaces web interactives',
    titleEn: 'Modern JavaScript & interactive web interfaces',
    summaryFr: 'Maîtriser le DOM, les requêtes fetch, les composants modernes et le débogage pas à pas.',
    summaryEn: 'Master DOM events, fetch API calls, modern components and structured debugging.',
    rateXaf: 2500,
    modulesFr: [
      { title: 'ES6+, tableaux & fonctions fléchées', durationMin: 60, detail: 'map, filter, reduce et syntaxe propre.' },
      { title: 'Événements & formulaires dynamiques', durationMin: 60, detail: 'Validation en direct et retours utilisateurs clairs.' },
      { title: 'Appels API & projet mini-tableau', durationMin: 60, detail: 'Afficher des données temps réel avec gestion d’erreurs.' },
    ],
    modulesEn: [
      { title: 'ES6+, arrays & arrow functions', durationMin: 60, detail: 'map, filter, reduce and clean syntax.' },
      { title: 'Events & dynamic forms', durationMin: 60, detail: 'Live validation and clear user feedback.' },
      { title: 'API calls & mini dashboard', durationMin: 60, detail: 'Render live data with graceful error handling.' },
    ],
  },
];

export interface StarterQcmQuestion {
  id: string;
  domain: 'maths' | 'physique' | 'programmation';
  questionFr: string;
  questionEn: string;
  options: string[];
  correctIndex: number;
  explanationFr: string;
  explanationEn: string;
}

export const STARTER_QCM_BANK: StarterQcmQuestion[] = [
  // Mathématiques
  {
    id: 'qcm-math-1',
    domain: 'maths',
    questionFr: 'Quelle est la solution de l’équation 3x − 9 = 6 ?',
    questionEn: 'What is the solution of 3x − 9 = 6?',
    options: ['x = 3', 'x = 5', 'x = 1', 'x = −1'],
    correctIndex: 1,
    explanationFr: 'On ajoute 9 des deux côtés : 3x = 15, donc x = 15 / 3 = 5.',
    explanationEn: 'Add 9 to both sides: 3x = 15, so x = 5.',
  },
  {
    id: 'qcm-math-2',
    domain: 'maths',
    questionFr: 'Quelle est la dérivée de f(x) = x² + 4x ?',
    questionEn: 'What is the derivative of f(x) = x² + 4x?',
    options: ['2x + 4', 'x + 4', '2x² + 4', '2x'],
    correctIndex: 0,
    explanationFr: 'La dérivée de x² est 2x et celle de 4x est 4, donc f’(x) = 2x + 4.',
    explanationEn: 'The derivative of x² is 2x and of 4x is 4, so f’(x) = 2x + 4.',
  },
  {
    id: 'qcm-math-3',
    domain: 'maths',
    questionFr: 'Dans un triangle rectangle, les côtés de l’angle droit mesurent 3 cm et 4 cm. Combien mesure l’hypoténuse ?',
    questionEn: 'In a right triangle with legs 3 cm and 4 cm, what is the hypotenuse?',
    options: ['6 cm', '7 cm', '5 cm', '12 cm'],
    correctIndex: 2,
    explanationFr: 'D’après Pythagore : √(3² + 4²) = √(9 + 16) = √25 = 5 cm.',
    explanationEn: 'By Pythagoras: √(3² + 4²) = √25 = 5 cm.',
  },
  // Physique
  {
    id: 'qcm-phys-1',
    domain: 'physique',
    questionFr: 'Quelle est la formule de la loi d’Ohm ?',
    questionEn: 'What is Ohm’s law formula?',
    options: ['P = U / I', 'U = R × I', 'F = m × a', 'v = d × t'],
    correctIndex: 1,
    explanationFr: 'La tension U (en volts) est égale au produit de la résistance R (en ohms) par l’intensité I (en ampères).',
    explanationEn: 'Voltage U equals resistance R multiplied by current I.',
  },
  {
    id: 'qcm-phys-2',
    domain: 'physique',
    questionFr: 'Une voiture parcourt 120 km en 2 heures. Quelle est sa vitesse moyenne ?',
    questionEn: 'A car travels 120 km in 2 hours. What is its average speed?',
    options: ['40 km/h', '60 km/h', '80 km/h', '240 km/h'],
    correctIndex: 1,
    explanationFr: 'v = d / t = 120 / 2 = 60 km/h.',
    explanationEn: 'v = d / t = 120 / 2 = 60 km/h.',
  },
  {
    id: 'qcm-phys-3',
    domain: 'physique',
    questionFr: 'Quelle est l’unité de la force dans le Système International ?',
    questionEn: 'What is the SI unit of force?',
    options: ['Joule (J)', 'Watt (W)', 'Newton (N)', 'Pascal (Pa)'],
    correctIndex: 2,
    explanationFr: 'La force s’exprime en newtons (N) : 1 N = 1 kg·m/s².',
    explanationEn: 'Force is measured in newtons (N).',
  },
  // Programmation
  {
    id: 'qcm-prog-1',
    domain: 'programmation',
    questionFr: 'En Python, qu’affiche print(2 ** 3) ?',
    questionEn: 'In Python, what does print(2 ** 3) output?',
    options: ['6', '8', '9', '23'],
    correctIndex: 1,
    explanationFr: 'L’opérateur ** calcule la puissance : 2³ = 2 × 2 × 2 = 8.',
    explanationEn: 'The ** operator computes exponentiation: 2³ = 8.',
  },
  {
    id: 'qcm-prog-2',
    domain: 'programmation',
    questionFr: 'Quel langage structure principalement le contenu d’une page web ?',
    questionEn: 'Which language primarily structures web page content?',
    options: ['HTML', 'SQL', 'Python', 'C'],
    correctIndex: 0,
    explanationFr: 'HTML définit la structure (titres, paragraphes, liens, formulaires) d’une page web.',
    explanationEn: 'HTML defines the semantic structure of a web page.',
  },
  {
    id: 'qcm-prog-3',
    domain: 'programmation',
    questionFr: 'En JavaScript, quelle méthode crée un nouveau tableau en transformant chaque élément ?',
    questionEn: 'In JavaScript, which method returns a new transformed array?',
    options: ['push()', 'map()', 'pop()', 'join()'],
    correctIndex: 1,
    explanationFr: 'map() applique une fonction à chaque élément et renvoie un nouveau tableau sans modifier l’original.',
    explanationEn: 'map() transforms each element and returns a new array.',
  },
];

export function mergeWithStarterTrainings(firestoreTrainings: PracticalTraining[]): PracticalTraining[] {
  const existingIds = new Set(firestoreTrainings.map((t) => t.id));
  const missingStarters = STARTER_PRACTICAL_COURSES.filter((s) => !existingIds.has(s.id));
  return [...firestoreTrainings, ...missingStarters];
}
