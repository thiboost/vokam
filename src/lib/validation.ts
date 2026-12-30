// Contraintes synchronisées avec firebase-blueprint.json et firestore.rules
export const FIELD_LIMITS = {
  id: { min: 1, max: 128, pattern: /^[a-zA-Z0-9_-]+$/ },
  displayName: { min: 1, max: 80 },
  courseTitle: { min: 2, max: 120 },
  subject: { min: 2, max: 60 },
  level: { min: 2, max: 40 },
  summary: { min: 4, max: 500 },
  roomCode: { min: 4, max: 20, pattern: /^[A-Z0-9-]+$/ },
  lessonTitle: { min: 2, max: 120 },
  objective: { min: 2, max: 300 },
  lessonContent: { min: 2, max: 4000 },
  quizQuestion: { min: 0, max: 400 },
  quizOptionsMax: 5,
  assignmentTitle: { min: 2, max: 140 },
  instructions: { min: 4, max: 3000 },
  dueLabel: { min: 1, max: 60 },
  questionsMax: 10,
  answerText: { min: 1, max: 8000 },
  reasoningSteps: { min: 0, max: 4000 },
  attachmentUrl: { min: 0, max: 500 },
  teacherFeedback: { min: 0, max: 4000 },
  fullName: { min: 2, max: 80 },
  age: { min: 10, max: 120 },
  whatsapp: { min: 6, max: 25, pattern: /^[+0-9\s\-()]+$/ },
  jobTitle: { min: 0, max: 80 },
  passwordMin: 6,
} as const;

export function truncateText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, FIELD_LIMITS.roomCode.max);
  return cleaned;
}

export function isValidOptionalHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (trimmed.length > FIELD_LIMITS.attachmentUrl.max) return false;
  return trimmed.startsWith('https://');
}

export function sanitizeStringList(items: string[], maxItems: number, maxItemLen = 1000): string[] {
  return items
    .map((item) => item.trim().slice(0, maxItemLen))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

export function getCourseImageUrl(key: string): string {
  switch (key) {
    case 'ai':
      return '/src/assets/images/course_ai_1798204411841.jpg';
    case 'editing':
      return '/src/assets/images/course_editing_1798204411297.jpg';
    case 'cyber':
    case 'network':
      return '/src/assets/images/course_cybersecurity_1798203902105.jpg';
    case 'pentesting':
      return '/src/assets/images/course_pentesting_1798203902214.jpg';
    case 'coding':
      return '/src/assets/images/course_coding_1798203902249.jpg';
    case 'math':
      return '/src/assets/images/course_math_geometry_1798159766529.jpg';
    case 'physics':
      return '/src/assets/images/course_physics_circuit_1798159767396.jpg';
    case 'literature':
      return '/src/assets/images/course_literature_history_1798159768134.jpg';
    default:
      return '/src/assets/images/hero_classroom_studio_1798159766519.jpg';
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatShortTime(ts?: unknown): string {
  if (!ts) return '—';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof ts === 'number') {
    return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  return '—';
}

function localizeErrorMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied') ||
    lower.includes('permission_denied')
  ) {
    return 'Accès insuffisant pour cette action. Rechargez la page ou reconnectez-vous.';
  }
  return raw;
}

export function getReadableError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed && parsed.error) return localizeErrorMessage(parsed.error);
    } catch {
      return localizeErrorMessage(err.message);
    }
    return localizeErrorMessage(err.message);
  }
  return 'Une erreur inattendue est survenue.';
}
