# Spécification de Sécurité Firestore (ClasseLive)

## 1. Invariants de données
1. **Isolation PII** : Les adresses email sont stockées uniquement dans `/users/{userId}/private/info`, lisibles et modifiables exclusivement par le propriétaire (`request.auth.uid == userId`) ou l'administrateur vérifié.
2. **Rôles sans auto-élévation** : À la création d'un profil dans `/users/{userId}`, un utilisateur standard ne peut définir que `role: "student"`. Le rôle `"teacher"` est réservé à l'administrateur amorcé (`paulgoliath79@gmail.com` avec `email_verified == true`) ou à un UID inscrit dans `/teachers/{uid}`.
3. **Intégrité parent-enfant (Master Gate)** : Une leçon (`/lessons/{lessonId}`), un devoir (`/assignments/{assignmentId}`) et une remise (`/submissions/{submissionId}`) doivent référencer un cours/devoir parent existant, et conserver le `teacherId` du cours parent.
4. **Propriété des remises** : Un étudiant ne peut créer et consulter que sa propre remise (`submissionId == request.auth.uid` et `studentId == request.auth.uid`). Il ne peut jamais modifier sa note (`score`), ses critères (`rubric*`), `isGraded`, `gradedBy` ou `teacherFeedback`.
5. **Verrouillage d'état terminal** : Une remise au statut `"graded"` ne peut plus être modifiée par l'étudiant. Seul l'enseignant propriétaire du cours ou l'administrateur peut modifier une correction.
6. **Immuabilité & Horodatage serveur** : `createdAt`, `submittedAt`, `studentId`, `courseId`, `assignmentId` et `teacherId` sont immuables après création. `createdAt` / `submittedAt` et `updatedAt` doivent valoir `request.time`.

## 2. Les 12 charges utiles hostiles ("Dirty Dozen")
1. **Auto-promotion enseignant** : Création `/users/{uid}` avec `role: "teacher"` par un utilisateur non-admin -> `PERMISSION_DENIED`.
2. **Fuite PII email** : Lecture `/users/{otherUid}/private/info` par un autre étudiant -> `PERMISSION_DENIED`.
3. **Spoofing email non vérifié** : Requête avec `email: "paulgoliath79@gmail.com"` mais `email_verified: false` -> `PERMISSION_DENIED`.
4. **Shadow field sur cours** : Création `/courses/{id}` contenant un champ inconnu `isFeatured: true` -> `PERMISSION_DENIED`.
5. **ID empoisonné (Resource Poisoning)** : Création `/courses/{1500_char_id}` -> `PERMISSION_DENIED`.
6. **Tableau non borné** : Création `/courses/{id}/lessons/{id}` avec `quizOptions` de taille 12 -> `PERMISSION_DENIED`.
7. **Auto-notation étudiant** : Création `/submissions/{uid}` avec `score: 20, isGraded: true, status: "graded"` par un étudiant -> `PERMISSION_DENIED`.
8. **Modification note par étudiant** : Update `/submissions/{uid}` changeant `score` ou `teacherFeedback` par l'étudiant -> `PERMISSION_DENIED`.
9. **Écrasement après correction** : Update `/submissions/{uid}` par l'étudiant lorsque `status == "graded"` -> `PERMISSION_DENIED`.
10. **Usurpation de `studentId`** : Création `/submissions/{otherUid}` avec `studentId: otherUid` par `uid` -> `PERMISSION_DENIED`.
11. **Requête list sans filtre propriétaire** : `list` sur `/submissions` sans filtrer sur `studentId` ou `teacherId` -> `PERMISSION_DENIED`.
12. **Horodatage falsifié** : Création `/courses/{id}/assignments/{id}` avec `createdAt` différent de `request.time` -> `PERMISSION_DENIED`.
