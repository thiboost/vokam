import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { LevelBadge, LevelTestResult, SimulationType } from '../types';

export interface DiagnosticQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

const QUESTION_BANKS: Record<string, DiagnosticQuestion[]> = {
  ai: [
    {
      id: 'ai-1',
      question: "Quel est l'objectif principal d'un prompt structuré en IA générative ?",
      options: [
        'Rendre la réponse plus lente',
        'Donner un rôle, un contexte et des contraintes claires',
        'Limiter le modèle à un seul mot',
        'Supprimer la mémoire de l’ordinateur',
      ],
      correctIndex: 1,
    },
    {
      id: 'ai-2',
      question: "Que signifie le terme « hallucination » pour un modèle de langage ?",
      options: [
        'Une panne électrique du serveur',
        'Une réponse inventée présentée avec assurance',
        'Un virus informatique classique',
        'Une mise à jour automatique du navigateur',
      ],
      correctIndex: 1,
    },
    {
      id: 'ai-3',
      question: 'À quoi sert la technique RAG (Retrieval-Augmented Generation) ?',
      options: [
        'À compresser des fichiers vidéo MP4',
        'À enrichir les réponses IA avec des sources externes vérifiées',
        'À remplacer totalement les bases de données',
        'À chiffrer un réseau Wi-Fi',
      ],
      correctIndex: 1,
    },
    {
      id: 'ai-4',
      question: 'Dans le machine learning supervisé, de quoi a-t-on besoin pour entraîner un modèle ?',
      options: [
        'Uniquement d’un fond d’écran sombre',
        'De données d’exemple accompagnées de leurs étiquettes',
        'De zéro donnée préalable',
        'Uniquement d’une carte graphique sans code',
      ],
      correctIndex: 1,
    },
    {
      id: 'ai-5',
      question: 'Quel réglage influence le degré de créativité / aléatoire d’une génération LLM ?',
      options: ['La résolution d’écran', 'La température', 'Le port USB', 'Le délai DNS'],
      correctIndex: 1,
    },
  ],
  coding: [
    {
      id: 'code-1',
      question: 'Quel est le rôle d’une fonction en programmation ?',
      options: [
        'Dupliquer des erreurs',
        'Regrouper un bloc de logique réutilisable',
        'Remplacer le système d’exploitation',
        'Éteindre le navigateur',
      ],
      correctIndex: 1,
    },
    {
      id: 'code-2',
      question: 'Quelle structure utilise-t-on pour parcourir tous les éléments d’un tableau ?',
      options: ['Un commentaire', 'Une boucle (for / forEach)', 'Un import CSS', 'Une constante vide'],
      correctIndex: 1,
    },
    {
      id: 'code-3',
      question: 'Quel est l’avantage principal de TypeScript par rapport à JavaScript ?',
      options: [
        'Il supprime le besoin de navigateur',
        'Il ajoute un typage statique pour détecter les erreurs tôt',
        'Il remplace SQL automatiquement',
        'Il rend les images plus lourdes',
      ],
      correctIndex: 1,
    },
    {
      id: 'code-4',
      question: 'Que renvoie généralement un code HTTP 404 ?',
      options: [
        'Succès complet',
        'Ressource introuvable',
        'Accès administrateur accordé',
        'Base de données sauvegardée',
      ],
      correctIndex: 1,
    },
    {
      id: 'code-5',
      question: 'Pourquoi utilise-t-on Git dans un projet logiciel ?',
      options: [
        'Pour augmenter la luminosité',
        'Pour suivre l’historique des modifications et collaborer',
        'Pour monter une piste audio',
        'Pour créer des polices de caractères',
      ],
      correctIndex: 1,
    },
  ],
  editing: [
    {
      id: 'edit-1',
      question: 'À quoi sert la timeline (ligne de temps) dans un logiciel de montage vidéo ?',
      options: [
        'À envoyer des emails',
        'À organiser chronologiquement plans, audio, titres et effets',
        'À tester des adresses IP',
        'À compiler du code Python',
      ],
      correctIndex: 1,
    },
    {
      id: 'edit-2',
      question: 'Que signifie une fréquence de 60 fps (images par seconde) ?',
      options: [
        '60 fichiers par minute',
        '60 images affichées chaque seconde pour une fluidité accrue',
        'Une vidéo de 60 minutes maximum',
        'Un taux d’échantillonnage audio',
      ],
      correctIndex: 1,
    },
    {
      id: 'edit-3',
      question: 'Quel est le but d’un J-cut en montage ?',
      options: [
        'Supprimer toute la bande son',
        'Faire démarrer l’audio du plan suivant avant l’image',
        'Inverser les couleurs en noir et blanc',
        'Augmenter la taille du fichier exporté',
      ],
      correctIndex: 1,
    },
    {
      id: 'edit-4',
      question: 'Quelle étape vient généralement juste après le montage brut (rough cut) et le rythme ?',
      options: [
        'La suppression de la caméra',
        'L’étalonnage couleur et le mixage audio',
        'L’installation d’un pare-feu',
        'La réinitialisation du disque',
      ],
      correctIndex: 1,
    },
    {
      id: 'edit-5',
      question: 'Quel format conteneur est le standard universel pour diffuser une vidéo web H.264 ?',
      options: ['.txt', '.mp4', '.exe', '.csv'],
      correctIndex: 1,
    },
  ],
  cyber: [
    {
      id: 'sec-1',
      question: 'Quel est le principe du moindre privilège en cybersécurité ?',
      options: [
        'Donner tous les droits admin à tout le monde',
        'Accorder uniquement les permissions nécessaires à une tâche',
        'Partager son mot de passe avec son équipe',
        'Désactiver les mises à jour de sécurité',
      ],
      correctIndex: 1,
    },
    {
      id: 'sec-2',
      question: 'Pourquoi hache-t-on un mot de passe avec un sel (salt) ?',
      options: [
        'Pour l’afficher plus clairement',
        'Pour empêcher les attaques par tables arc-en-ciel et comparer sans stocker en clair',
        'Pour raccourcir sa longueur',
        'Pour accélérer le réseau Wi-Fi',
      ],
      correctIndex: 1,
    },
    {
      id: 'sec-3',
      question: 'Quelle attaque consiste à injecter du code SQL malveillant dans un formulaire ?',
      options: ['Phishing', 'Injection SQL', 'Montage parallèle', 'Compression LZ77'],
      correctIndex: 1,
    },
    {
      id: 'sec-4',
      question: 'Quel est le rôle d’un pare-feu (firewall) ?',
      options: [
        'Éditer des images vectorielles',
        'Filtrer le trafic réseau entrant et sortant selon des règles',
        'Augmenter la RAM',
        'Sauvegarder automatiquement dans le presse-papiers',
      ],
      correctIndex: 1,
    },
    {
      id: 'sec-5',
      question: 'Avant de réaliser un test d’intrusion (pentest), que faut-il obligatoirement ?',
      options: [
        'Publier l’exploit sur les réseaux sociaux',
        'Une autorisation écrite et un périmètre clairement défini',
        'Désactiver l’antivirus du client sans prévenir',
        'Aucun accord si c’est en journée',
      ],
      correctIndex: 1,
    },
  ],
};

export function getDiagnosticQuestionsForCourse(
  simulationType?: SimulationType,
  subject?: string
): DiagnosticQuestion[] {
  const s = (subject || '').toLowerCase();
  if (simulationType === 'ai' || s.includes('ia') || s.includes('intel')) {
    return QUESTION_BANKS.ai;
  }
  if (simulationType === 'editing' || s.includes('montage') || s.includes('vidéo') || s.includes('video')) {
    return QUESTION_BANKS.editing;
  }
  if (
    simulationType === 'cyber' ||
    simulationType === 'pentesting' ||
    s.includes('cyber') ||
    s.includes('pentest') ||
    s.includes('sécurité') ||
    s.includes('securite')
  ) {
    return QUESTION_BANKS.cyber;
  }
  return QUESTION_BANKS.coding;
}

export function computeLevelBadge(score: number, total: number): LevelBadge {
  const pct = total > 0 ? score / total : 0;
  if (pct <= 0.4) return 'debutant';
  if (pct <= 0.75) return 'intermediaire';
  return 'avance';
}

export function getLevelBadgeLabel(badge: LevelBadge): string {
  switch (badge) {
    case 'avance':
      return 'Avancé';
    case 'intermediaire':
      return 'Intermédiaire';
    default:
      return 'Débutant';
  }
}

export function getLevelBadgeClasses(badge: LevelBadge): string {
  switch (badge) {
    case 'avance':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
    case 'intermediaire':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    default:
      return 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800';
  }
}

export async function saveLevelTestResult(params: {
  courseId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  score: number;
  total: number;
}): Promise<LevelTestResult> {
  const { courseId, studentId, studentName, teacherId, score, total } = params;
  const levelBadge = computeLevelBadge(score, total);
  const cleanName = studentName.trim().slice(0, 80) || 'Étudiant';
  const cleanScore = Math.max(0, Math.min(Math.round(score), Math.round(total)));
  const cleanTotal = Math.max(1, Math.min(Math.round(total), 20));
  const path = `courses/${courseId}/levelTests/${studentId}`;
  const docRef = doc(db, 'courses', courseId, 'levelTests', studentId);
  try {
    await setDoc(docRef, {
      courseId,
      studentId,
      studentName: cleanName,
      teacherId,
      score: cleanScore,
      total: cleanTotal,
      levelBadge,
      updatedAt: serverTimestamp(),
    });
    return {
      id: studentId,
      courseId,
      studentId,
      studentName: cleanName,
      teacherId,
      score: cleanScore,
      total: cleanTotal,
      levelBadge,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function fetchMyLevelTest(
  courseId: string,
  studentId: string
): Promise<LevelTestResult | null> {
  const path = `courses/${courseId}/levelTests/${studentId}`;
  try {
    const snap = await getDoc(doc(db, 'courses', courseId, 'levelTests', studentId));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      id: snap.id,
      courseId: String(d.courseId || courseId),
      studentId: String(d.studentId || studentId),
      studentName: String(d.studentName || 'Étudiant'),
      teacherId: String(d.teacherId || ''),
      score: Number(d.score || 0),
      total: Number(d.total || 5),
      levelBadge: (d.levelBadge as LevelBadge) || 'debutant',
      updatedAt: d.updatedAt,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function fetchCourseLevelTests(
  courseId: string,
  userId: string,
  isTeacherOfCourse: boolean,
  isAdmin: boolean
): Promise<LevelTestResult[]> {
  if (!isTeacherOfCourse && !isAdmin) {
    const own = await fetchMyLevelTest(courseId, userId);
    return own ? [own] : [];
  }
  const path = `courses/${courseId}/levelTests`;
  try {
    const q = isAdmin
      ? collection(db, 'courses', courseId, 'levelTests')
      : query(collection(db, 'courses', courseId, 'levelTests'), where('teacherId', '==', userId));
    const snap = await getDocs(q);
    const list: LevelTestResult[] = snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        courseId: String(d.courseId || courseId),
        studentId: String(d.studentId || docSnap.id),
        studentName: String(d.studentName || 'Étudiant'),
        teacherId: String(d.teacherId || ''),
        score: Number(d.score || 0),
        total: Number(d.total || 5),
        levelBadge: (d.levelBadge as LevelBadge) || 'debutant',
        updatedAt: d.updatedAt,
      };
    });
    return list.sort((a, b) => b.score - a.score);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}
