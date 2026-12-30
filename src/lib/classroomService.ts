import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  FIELD_LIMITS,
  isValidOptionalHttpsUrl,
  normalizeRoomCode,
  sanitizeStringList,
  truncateText,
} from './validation';
import type {
  Assignment,
  AssignmentKind,
  AssignmentStatus,
  Course,
  CourseImageKey,
  Enrollment,
  Lesson,
  SimulationType,
  Submission,
  SubmissionStatus,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// -----------------------------------------------------------------------------
// Courses
// -----------------------------------------------------------------------------
export async function fetchCourses(userId: string, isTeacher: boolean, isAdmin: boolean): Promise<Course[]> {
  const path = 'courses';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(40))
      : isTeacher
        ? query(collection(db, path), where('teacherId', '==', userId), limit(40))
        : query(collection(db, path), where('isPublished', '==', true), limit(40));

    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }));

    // If teacher also wants published courses from others (when non-admin)
    if (isTeacher && !isAdmin) {
      const pubSnap = await getDocs(query(collection(db, path), where('isPublished', '==', true), limit(40)));
      const map = new Map<string, Course>();
      for (const c of items) map.set(c.id, c);
      for (const d of pubSnap.docs) {
        if (!map.has(d.id)) map.set(d.id, { id: d.id, ...(d.data() as Omit<Course, 'id'>) });
      }
      return Array.from(map.values());
    }

    return items;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    const code = String((error as { code?: unknown } | null)?.code ?? '').toLowerCase();
    if (
      (isAdmin || isTeacher) &&
      (code.includes('permission-denied') || msg.includes('missing or insufficient permissions'))
    ) {
      console.warn('Elevated courses query denied; falling back to published courses.');
      try {
        const fallbackSnap = await getDocs(
          query(collection(db, path), where('isPublished', '==', true), limit(40))
        );
        return fallbackSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }));
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCourse(input: {
  title: string;
  subject: string;
  level: string;
  summary: string;
  roomCode: string;
  simulationType: SimulationType;
  imageKey: CourseImageKey;
  teacherId: string;
  teacherName: string;
  isPublished: boolean;
  isCommonCore?: boolean;
  commonCoreGroup?: string;
  sharedRoomCode?: string;
  aiAutoReplyEnabled?: boolean;
}): Promise<string> {
  const id = makeId('crs');
  const path = `courses/${id}`;
  const roomCode = normalizeRoomCode(input.roomCode) || `SALLE-${Math.floor(100 + Math.random() * 899)}`;

  const cleanTitle = truncateText(input.title, FIELD_LIMITS.courseTitle.max);
  const cleanSummary = truncateText(input.summary, FIELD_LIMITS.summary.max);
  if (cleanTitle.length < 2 || cleanSummary.length < 4) {
    throw new Error('Veuillez saisir un titre et un résumé valides.');
  }

  const payload: Record<string, unknown> = {
    title: cleanTitle,
    subject: truncateText(input.subject, FIELD_LIMITS.subject.max),
    level: truncateText(input.level, FIELD_LIMITS.level.max),
    summary: cleanSummary,
    roomCode: roomCode.length >= 4 ? roomCode : `CL-${roomCode}01`,
    simulationType: input.simulationType,
    imageKey: input.imageKey,
    teacherId: input.teacherId,
    teacherName: truncateText(input.teacherName, FIELD_LIMITS.displayName.max),
    isPublished: input.isPublished,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof input.isCommonCore === 'boolean') payload.isCommonCore = input.isCommonCore;
  if (input.commonCoreGroup) payload.commonCoreGroup = truncateText(input.commonCoreGroup, 80);
  if (input.sharedRoomCode) payload.sharedRoomCode = normalizeRoomCode(input.sharedRoomCode).slice(0, 24);
  if (typeof input.aiAutoReplyEnabled === 'boolean') payload.aiAutoReplyEnabled = input.aiAutoReplyEnabled;

  try {
    await setDoc(doc(db, 'courses', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourseMeetLink(
  courseId: string,
  meetUri: string,
  meetCode: string
): Promise<void> {
  const path = `courses/${courseId}`;
  const cleanUri = meetUri.trim().slice(0, 300);
  if (cleanUri !== '' && !cleanUri.startsWith('https://')) {
    throw new Error('Le lien de la salle vidéo doit commencer par https://.');
  }
  const cleanCode = meetCode.trim().slice(0, 40);
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      meetUri: cleanUri,
      meetCode: cleanCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCoursePublishState(
  courseId: string,
  isPublished: boolean
): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCourseSettings(
  courseId: string,
  patch: Partial<
    Pick<
      Course,
      'isCommonCore' | 'commonCoreGroup' | 'sharedRoomCode' | 'aiAutoReplyEnabled' | 'isPublished'
    >
  >
): Promise<void> {
  const path = `courses/${courseId}`;
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.isCommonCore === 'boolean') data.isCommonCore = patch.isCommonCore;
  if (typeof patch.commonCoreGroup === 'string') {
    data.commonCoreGroup = truncateText(patch.commonCoreGroup, 80);
  }
  if (typeof patch.sharedRoomCode === 'string') {
    data.sharedRoomCode = patch.sharedRoomCode ? normalizeRoomCode(patch.sharedRoomCode).slice(0, 24) : '';
  }
  if (typeof patch.aiAutoReplyEnabled === 'boolean') {
    data.aiAutoReplyEnabled = patch.aiAutoReplyEnabled;
  }
  if (typeof patch.isPublished === 'boolean') {
    data.isPublished = patch.isPublished;
  }
  try {
    await updateDoc(doc(db, 'courses', courseId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourse(courseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${courseId}`);
  }
}

// -----------------------------------------------------------------------------
// Lessons
// -----------------------------------------------------------------------------
export async function fetchLessons(
  courseId: string,
  isTeacherOfCourse: boolean,
  userId: string,
  isAdmin = false
): Promise<Lesson[]> {
  const path = `courses/${courseId}/lessons`;
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(40))
      : isTeacherOfCourse
        ? query(collection(db, path), where('teacherId', '==', userId), limit(40))
        : query(collection(db, path), where('isVisible', '==', true), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Lesson, 'id'>) }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLesson(input: {
  courseId: string;
  teacherId: string;
  title: string;
  orderIndex: number;
  objective: string;
  content: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
}): Promise<string> {
  const id = makeId('lsn');
  const path = `courses/${input.courseId}/lessons/${id}`;
  const cleanOptions = sanitizeStringList(input.quizOptions, FIELD_LIMITS.quizOptionsMax, 240);
  const safeCorrect = Math.min(Math.max(Math.round(input.quizCorrectIndex), 0), Math.max(0, cleanOptions.length - 1));

  try {
    await setDoc(doc(db, 'courses', input.courseId, 'lessons', id), {
      courseId: input.courseId,
      teacherId: input.teacherId,
      title: truncateText(input.title, FIELD_LIMITS.lessonTitle.max),
      orderIndex: Math.min(Math.max(Math.round(input.orderIndex), 0), 100),
      objective: truncateText(input.objective, FIELD_LIMITS.objective.max),
      content: truncateText(input.content, FIELD_LIMITS.lessonContent.max),
      quizQuestion: truncateText(input.quizQuestion, FIELD_LIMITS.quizQuestion.max),
      quizOptions: cleanOptions,
      quizCorrectIndex: safeCorrect,
      isVisible: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// -----------------------------------------------------------------------------
// Enrollments & Lesson Progress
// -----------------------------------------------------------------------------
export async function fetchMyEnrollment(courseId: string, studentId: string): Promise<Enrollment | null> {
  const path = `courses/${courseId}/enrollments/${studentId}`;
  try {
    const snap = await getDoc(doc(db, 'courses', courseId, 'enrollments', studentId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Enrollment, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleLessonCompletion(input: {
  courseId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  lessonId: string;
  existing: Enrollment | null;
}): Promise<Enrollment> {
  const ref = doc(db, 'courses', input.courseId, 'enrollments', input.studentId);
  const path = `courses/${input.courseId}/enrollments/${input.studentId}`;
  const currentIds = input.existing?.completedLessonIds || [];
  const nextIds = currentIds.includes(input.lessonId)
    ? currentIds.filter((id) => id !== input.lessonId)
    : [...currentIds, input.lessonId].slice(0, 50);

  try {
    if (!input.existing) {
      await setDoc(ref, {
        courseId: input.courseId,
        studentId: input.studentId,
        studentName: truncateText(input.studentName, FIELD_LIMITS.displayName.max),
        teacherId: input.teacherId,
        completedLessonIds: nextIds,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        studentName: truncateText(input.studentName, FIELD_LIMITS.displayName.max),
        completedLessonIds: nextIds,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: input.studentId,
      courseId: input.courseId,
      studentId: input.studentId,
      studentName: truncateText(input.studentName, FIELD_LIMITS.displayName.max),
      teacherId: input.teacherId,
      completedLessonIds: nextIds,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Assignments
// -----------------------------------------------------------------------------
export async function fetchAssignments(
  courseId: string,
  userId: string,
  isTeacherOfCourse: boolean,
  isAdmin: boolean
): Promise<Assignment[]> {
  const path = `courses/${courseId}/assignments`;
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(40))
      : isTeacherOfCourse
        ? query(collection(db, path), where('teacherId', '==', userId), limit(40))
        : query(collection(db, path), where('status', 'in', ['open', 'live', 'closed']), limit(40));

    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAssignment(input: {
  courseId: string;
  teacherId: string;
  title: string;
  instructions: string;
  kind: AssignmentKind;
  status: AssignmentStatus;
  dueLabel: string;
  durationMinutes: number;
  maxScore: number;
  questions: string[];
}): Promise<string> {
  const id = makeId('asg');
  const path = `courses/${input.courseId}/assignments/${id}`;

  try {
    await setDoc(doc(db, 'courses', input.courseId, 'assignments', id), {
      courseId: input.courseId,
      teacherId: input.teacherId,
      title: truncateText(input.title, FIELD_LIMITS.assignmentTitle.max),
      instructions: truncateText(input.instructions, FIELD_LIMITS.instructions.max),
      kind: input.kind,
      status: input.status,
      dueLabel: truncateText(input.dueLabel, FIELD_LIMITS.dueLabel.max),
      durationMinutes: Math.min(Math.max(Math.round(input.durationMinutes), 1), 180),
      maxScore: Math.min(Math.max(Math.round(input.maxScore), 1), 100),
      questions: sanitizeStringList(input.questions, FIELD_LIMITS.questionsMax, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAssignmentStatus(
  courseId: string,
  assignmentId: string,
  status: AssignmentStatus
): Promise<void> {
  const path = `courses/${courseId}/assignments/${assignmentId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'assignments', assignmentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Submissions & Teacher Grading
// -----------------------------------------------------------------------------
export async function submitExercise(input: {
  courseId: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  maxScore: number;
  answerText: string;
  reasoningSteps: string;
  attachmentUrl: string;
  liveAnswers: string[];
  existing: Submission | null;
}): Promise<void> {
  const path = `courses/${input.courseId}/assignments/${input.assignmentId}/submissions/${input.studentId}`;
  const cleanUrl = input.attachmentUrl.trim();
  if (!isValidOptionalHttpsUrl(cleanUrl)) {
    throw new Error('Le lien de pièce jointe doit commencer par https://.');
  }
  const cleanAnswer = truncateText(input.answerText, FIELD_LIMITS.answerText.max);
  if (cleanAnswer.length < 1) {
    throw new Error('Veuillez saisir votre réponse avant d’envoyer l’exercice.');
  }
  const cleanSteps = truncateText(input.reasoningSteps, FIELD_LIMITS.reasoningSteps.max);
  const cleanLive = sanitizeStringList(input.liveAnswers, FIELD_LIMITS.questionsMax, 600);

  const ref = doc(db, 'courses', input.courseId, 'assignments', input.assignmentId, 'submissions', input.studentId);

  try {
    if (!input.existing) {
      await setDoc(ref, {
        courseId: input.courseId,
        assignmentId: input.assignmentId,
        studentId: input.studentId,
        studentName: truncateText(input.studentName, FIELD_LIMITS.displayName.max),
        teacherId: input.teacherId,
        answerText: cleanAnswer,
        reasoningSteps: cleanSteps,
        attachmentUrl: cleanUrl,
        liveAnswers: cleanLive,
        status: 'submitted',
        score: 0,
        maxScore: Math.min(Math.max(Math.round(input.maxScore), 1), 100),
        rubricUnderstanding: 0,
        rubricMethod: 0,
        rubricPresentation: 0,
        teacherFeedback: '',
        isGraded: false,
        gradedBy: '',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        answerText: cleanAnswer,
        reasoningSteps: cleanSteps,
        attachmentUrl: cleanUrl,
        liveAnswers: cleanLive,
        status: 'submitted',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function gradeSubmission(input: {
  courseId: string;
  assignmentId: string;
  submissionId: string;
  teacherId: string;
  status: Extract<SubmissionStatus, 'graded' | 'revision_requested'>;
  score: number;
  maxScore: number;
  rubricUnderstanding: number;
  rubricMethod: number;
  rubricPresentation: number;
  teacherFeedback: string;
}): Promise<void> {
  const path = `courses/${input.courseId}/assignments/${input.assignmentId}/submissions/${input.submissionId}`;
  const clampedScore = Math.min(Math.max(Number(input.score.toFixed(1)), 0), input.maxScore);
  try {
    await updateDoc(
      doc(db, 'courses', input.courseId, 'assignments', input.assignmentId, 'submissions', input.submissionId),
      {
        status: input.status,
        score: clampedScore,
        rubricUnderstanding: Math.min(Math.max(Math.round(input.rubricUnderstanding), 0), 5),
        rubricMethod: Math.min(Math.max(Math.round(input.rubricMethod), 0), 5),
        rubricPresentation: Math.min(Math.max(Math.round(input.rubricPresentation), 0), 5),
        teacherFeedback: truncateText(input.teacherFeedback, FIELD_LIMITS.teacherFeedback.max),
        isGraded: input.status === 'graded',
        gradedBy: input.teacherId,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Explicit One-Shot Seed (triggered only by teacher/admin button click)
// -----------------------------------------------------------------------------
export async function seedSampleCurriculum(teacherId: string, teacherName: string): Promise<void> {
  const safeTeacherName = truncateText(teacherName, FIELD_LIMITS.displayName.max);
  const batch = writeBatch(db);

  const ai1Id = 'crs-ia-fondamentaux';
  const ai2Id = 'crs-ia-agents-rag';
  const prog1Id = 'crs-prog-web-ts';
  const prog2Id = 'crs-prog-python-api';
  const mont1Id = 'crs-montage-video';
  const mont2Id = 'crs-montage-motion';

  batch.set(doc(db, 'courses', ai1Id), {
    title: 'IA Générative & Prompt Engineering',
    subject: 'Intelligence Artificielle',
    level: 'Débutant',
    summary: 'Maîtriser les grands modèles de langage, structurer des prompts fiables, évaluer les sorties et éviter les hallucinations.',
    roomCode: 'AI-101',
    simulationType: 'ai',
    imageKey: 'ai',
    isCommonCore: true,
    commonCoreGroup: 'Tronc commun IA & Prog',
    sharedRoomCode: 'TC-TECH',
    aiAutoReplyEnabled: true,
    teacherId,
    teacherName: safeTeacherName,
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', ai2Id), {
    title: 'Agents IA, Automatisation & RAG',
    subject: 'Intelligence Artificielle',
    level: 'Intermédiaire',
    summary: 'Construire des assistants intelligents reliés à des documents réels, concevoir des workflows autonomes et mesurer la qualité.',
    roomCode: 'AI-202',
    simulationType: 'ai',
    imageKey: 'ai',
    aiAutoReplyEnabled: true,
    teacherId,
    teacherName: safeTeacherName,
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', prog1Id), {
    title: 'Programmation Moderne : JavaScript & TypeScript',
    subject: 'Programmation',
    level: 'Débutant / Intermédiaire',
    summary: 'Apprendre la logique algorithmique, les fonctions, les types stricts et le développement d’interfaces web interactives.',
    roomCode: 'PROG-101',
    simulationType: 'coding',
    imageKey: 'coding',
    isCommonCore: true,
    commonCoreGroup: 'Tronc commun IA & Prog',
    sharedRoomCode: 'TC-TECH',
    aiAutoReplyEnabled: false,
    teacherId,
    teacherName: safeTeacherName,
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', prog2Id), {
    title: 'Python, APIs & Back-End Sécurisé',
    subject: 'Programmation',
    level: 'Intermédiaire',
    summary: 'Développer des scripts d’automatisation, des API REST propres, valider les entrées utilisateur et protéger ses clés serveur.',
    roomCode: 'PROG-204',
    simulationType: 'coding',
    imageKey: 'coding',
    aiAutoReplyEnabled: false,
    teacherId,
    teacherName: safeTeacherName,
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', mont1Id), {
    title: 'Montage Vidéo Professionnel & Storytelling',
    subject: 'Montage vidéo',
    level: 'Débutant',
    summary: 'Organiser ses rushs, maîtriser la timeline, réussir les cuts (J-cut / L-cut), rythmer une histoire et exporter pour le web.',
    roomCode: 'MONT-101',
    simulationType: 'editing',
    imageKey: 'editing',
    aiAutoReplyEnabled: false,
    teacherId,
    teacherName: safeTeacherName,
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', mont2Id), {
    title: 'Motion Design, Étalonnage & Mixage Audio',
    subject: 'Montage vidéo',
    level: 'Intermédiaire',
    summary: 'Créer des animations typographiques dynamiques, harmoniser la colorimétrie et équilibrer voix, musique et effets sonores.',
    roomCode: 'MONT-202',
    simulationType: 'editing',
    imageKey: 'editing',
    aiAutoReplyEnabled: false,
    teacherId,
    teacherName: safeTeacherName,
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 6 starter lessons (1 per course)
  batch.set(doc(db, 'courses', ai1Id, 'lessons', 'lsn-prompt-struct'), {
    courseId: ai1Id,
    teacherId,
    title: 'Anatomie d’un prompt efficace',
    orderIndex: 0,
    objective: 'Structurer une consigne claire avec rôle, contexte, format attendu et garde-fous.',
    content: 'Un bon prompt précise 4 éléments : (1) le rôle attendu, (2) le contexte réel et l’audience, (3) la tâche exacte avec un exemple si possible, et (4) le format de sortie souhaité (liste, tableau, JSON). Vérifiez toujours les faits importants pour écarter les hallucinations.',
    quizQuestion: 'Quel élément rend un prompt IA nettement plus fiable ?',
    quizOptions: ['Écrire le moins de mots possible', 'Préciser le rôle, le contexte et le format de sortie', 'Éviter toute contrainte'],
    quizCorrectIndex: 1,
    isVisible: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', ai2Id, 'lessons', 'lsn-rag-bases'), {
    courseId: ai2Id,
    teacherId,
    title: 'Comprendre le RAG et les agents outils',
    orderIndex: 0,
    objective: 'Expliquer comment connecter un modèle IA à des documents vérifiés et des actions ciblées.',
    content: 'La génération augmentée par recherche (RAG) découpe vos documents en segments indexés. À chaque question, seuls les passages pertinents sont injectés dans le contexte du modèle. Résultat : des réponses traçables, actualisées et beaucoup moins sujettes aux inventions.',
    quizQuestion: 'Quel est le principal bénéfice de la méthode RAG ?',
    quizOptions: ['Supprimer les sources', 'Fonder les réponses sur des documents pertinents et vérifiables', 'Augmenter la taille des vidéos'],
    quizCorrectIndex: 1,
    isVisible: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', prog1Id, 'lessons', 'lsn-ts-bases'), {
    courseId: prog1Id,
    teacherId,
    title: 'Variables, fonctions & typage strict',
    orderIndex: 0,
    objective: 'Écrire des fonctions réutilisables et typées en TypeScript pour limiter les bugs.',
    content: 'En TypeScript, déclarer les types d’entrée et de sortie d’une fonction agit comme un contrat clair. L’éditeur et le compilateur signalent immédiatement les erreurs de format avant même l’exécution du programme dans le navigateur.',
    quizQuestion: 'Pourquoi utiliser TypeScript sur une application web ?',
    quizOptions: ['Pour détecter des erreurs de type avant l’exécution', 'Pour remplacer le réseau Internet', 'Pour compresser automatiquement les vidéos'],
    quizCorrectIndex: 0,
    isVisible: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', prog2Id, 'lessons', 'lsn-api-validation'), {
    courseId: prog2Id,
    teacherId,
    title: 'Concevoir une API propre et sûre',
    orderIndex: 0,
    objective: 'Valider les entrées serveur et protéger les clés API hors du client.',
    content: 'Ne stockez jamais une clé secrète dans le code front-end. Placez vos appels sensibles derrière une route serveur qui vérifie les paramètres, applique des limites de requêtes et renvoie des codes HTTP explicites (200, 400, 401, 404, 500).',
    quizQuestion: 'Où doit toujours résider une clé API privée ?',
    quizOptions: ['Dans un fichier JavaScript public du navigateur', 'Uniquement côté serveur dans une variable d’environnement', 'Dans un message de discussion'],
    quizCorrectIndex: 1,
    isVisible: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', mont1Id, 'lessons', 'lsn-rythme-cuts'), {
    courseId: mont1Id,
    teacherId,
    title: 'Rythme, coupes invisibles & J-cut',
    orderIndex: 0,
    objective: 'Fluidifier un montage grâce au raccord dans le mouvement et aux transitions sonores.',
    content: 'Un montage professionnel se remarque à peine : coupez dans l’action, variez les valeurs de plan (plan large, rapproché, détail) et utilisez les J-cuts (le son du plan suivant entre 0,5 à 1 seconde avant l’image) pour capter naturellement l’attention.',
    quizQuestion: 'Qu’est-ce qu’un J-cut en montage vidéo ?',
    quizOptions: ['Une suppression totale du son', 'L’audio du plan suivant qui démarre avant son image', 'Un export en basse définition'],
    quizCorrectIndex: 1,
    isVisible: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'courses', mont2Id, 'lessons', 'lsn-etalonnage-audio'), {
    courseId: mont2Id,
    teacherId,
    title: 'Hiérarchie sonore & bases de l’étalonnage',
    orderIndex: 0,
    objective: 'Équilibrer la voix principale autour de -6 dB et corriger la balance des blancs.',
    content: 'Une image moyenne passe mieux qu’un mauvais son. Commencez par nettoyer la voix (filtre passe-haut, compression légère), abaissez la musique sous le dialogue (-18 à -24 dB), puis réalisez d’abord la correction primaire (exposition, contraste, balance des blancs) avant le look créatif.',
    quizQuestion: 'Quelle piste audio doit rester prioritaire dans un tutoriel vidéo ?',
    quizOptions: ['La musique de fond à plein volume', 'La voix / narration claire et équilibrée', 'Les bruits de transition'],
    quizCorrectIndex: 1,
    isVisible: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'courses');
  }
}
