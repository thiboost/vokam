import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { truncateText } from './validation';
import type {
  ActiveRoomSummary,
  AdminUserEntry,
  StudentRegistration,
  UserProfile,
  UserRole,
} from '../types';

/**
 * Récupère tous les utilisateurs inscrits pour l'administrateur,
 * incluant l'email privé (users/{uid}/private/info) et le registre teachers/{uid}.
 */
export async function fetchAllUsersForAdmin(): Promise<AdminUserEntry[]> {
  try {
    const [usersSnap, teachersSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'teachers'), limit(100))),
    ]);

    const teacherIds = new Set(teachersSnap.docs.map((d) => d.id));
    const profiles = usersSnap.docs.map((d) => d.data() as UserProfile);

    const enriched = await Promise.all(
      profiles.map(async (profile) => {
        let email = '';
        let registration: StudentRegistration | null = null;
        try {
          const [privSnap, regSnap] = await Promise.all([
            getDoc(doc(db, 'users', profile.uid, 'private', 'info')),
            getDoc(doc(db, 'users', profile.uid, 'private', 'registration')),
          ]);
          if (privSnap.exists()) {
            const data = privSnap.data() as { email?: string };
            email = typeof data.email === 'string' ? data.email : '';
          }
          if (regSnap.exists()) {
            registration = regSnap.data() as StudentRegistration;
          }
        } catch {
          // Ignore missing private document
        }
        return {
          ...profile,
          email,
          hasTeacherRecord: teacherIds.has(profile.uid),
          registration,
        } satisfies AdminUserEntry;
      })
    );

    return enriched.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

/**
 * Liste les utilisateurs disponibles pour recevoir une invitation directe in-app.
 * - Admin : tous les utilisateurs inscrits
 * - Enseignant : uniquement les étudiants (conforme à firestore.rules)
 */
export async function fetchDirectoryForInvite(
  isAdmin: boolean,
  isTeacher: boolean
): Promise<UserProfile[]> {
  if (!isAdmin && !isTeacher) return [];
  try {
    const q = isAdmin
      ? query(collection(db, 'users'), limit(100))
      : query(collection(db, 'users'), where('role', '==', 'student'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

/**
 * Modifie le rôle d'un utilisateur (étudiant <-> enseignant) de manière atomique
 * en synchronisant users/{uid}.role et teachers/{uid}.
 */
export async function setUserRoleAsAdmin(input: {
  uid: string;
  displayName: string;
  nextRole: UserRole;
  adminUid: string;
}): Promise<void> {
  const path = `users/${input.uid}`;
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', input.uid);
  const teacherRef = doc(db, 'teachers', input.uid);

  batch.update(userRef, {
    role: input.nextRole,
    updatedAt: serverTimestamp(),
  });

  if (input.nextRole === 'teacher') {
    batch.set(teacherRef, {
      uid: input.uid,
      displayName: truncateText(input.displayName || 'Enseignant', 80),
      grantedBy: input.adminUid,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.delete(teacherRef);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Supprime le profil utilisateur (public, privé et statut enseignant si présent).
 */
export async function deleteUserAsAdmin(uid: string, hasTeacherRecord: boolean): Promise<void> {
  const path = `users/${uid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'private', 'info'));
  batch.delete(doc(db, 'users', uid, 'private', 'registration'));
  batch.delete(doc(db, 'userLocations', uid));
  if (hasTeacherRecord) {
    batch.delete(doc(db, 'teachers', uid));
  }
  batch.delete(doc(db, 'users', uid));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Récupère l'état temps réel des salles de visioconférence actives sur le serveur.
 */
export async function fetchActiveVideoRooms(): Promise<ActiveRoomSummary[]> {
  const res = await fetch('/api/rooms/active');
  if (!res.ok) {
    throw new Error('Impossible de charger les salles actives.');
  }
  const data = (await res.json()) as { rooms?: ActiveRoomSummary[] };
  return Array.isArray(data.rooms) ? data.rooms : [];
}
