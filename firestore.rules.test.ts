/**
 * Matrice de vérification statique des règles Firestore (ClasseLive)
 * Correspond aux 12 charges utiles hostiles décrites dans security_spec.md.
 *
 * Exécutable avec @firebase/rules-unit-testing lorsque l'émulateur Firestore est démarré.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Auto-promotion enseignant sur /users/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Fuite PII sur /users/{otherUid}/private/info', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Spoofing email admin non vérifié', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Champ parasite sur /courses/{courseId}', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'ID document > 128 caractères', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Liste quizOptions > 5 éléments', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Auto-notation étudiant à la création de remise', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Modification note ou feedback par étudiant', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Écrasement d’une remise après statut graded', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Usurpation de studentId à la création', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Requête list sans contrainte propriétaire sur submissions', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Horodatage client différent de request.time', expected: 'PERMISSION_DENIED' },
] as const;
