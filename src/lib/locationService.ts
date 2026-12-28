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
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { buildUserLocationPayload } from './locationUtils';
import type { LocationSource, UserLocation, UserRole } from '../types';

export async function fetchMyUserLocation(uid: string): Promise<UserLocation | null> {
  if (!uid) return null;
  const path = `userLocations/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userLocations', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserLocation;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveMyUserLocation(input: {
  uid: string;
  displayName: string;
  role: UserRole;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  city?: string;
  neighborhood?: string;
  country?: string;
  source: LocationSource;
}): Promise<UserLocation> {
  const payload = buildUserLocationPayload(input);
  const path = `userLocations/${payload.uid}`;
  try {
    await setDoc(doc(db, 'userLocations', payload.uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return {
      ...payload,
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeMyUserLocation(uid: string): Promise<void> {
  if (!uid) return;
  const path = `userLocations/${uid}`;
  try {
    await deleteDoc(doc(db, 'userLocations', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Lists shared locations according to role (matches firestore.rules):
 * - Admin: all users who opted in
 * - Teacher: students only (explicit role filter required by rules)
 */
export async function fetchVisibleUserLocations(
  isAdmin: boolean,
  isTeacher: boolean
): Promise<UserLocation[]> {
  if (!isAdmin && !isTeacher) return [];
  try {
    const q = isAdmin
      ? query(collection(db, 'userLocations'), limit(200))
      : query(collection(db, 'userLocations'), where('role', '==', 'student'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserLocation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userLocations');
  }
}

export function requestBrowserGeolocation(): Promise<{
  lat: number;
  lng: number;
  accuracyMeters: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('La géolocalisation n’est pas prise en charge par ce navigateur.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy ?? 0,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Autorisation de localisation refusée. Activez-la dans les réglages du navigateur ou choisissez votre ville manuellement.'
            )
          );
          return;
        }
        if (err.code === err.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              'Position GPS momentanément indisponible. Vous pouvez sélectionner votre ville manuellement.'
            )
          );
          return;
        }
        if (err.code === err.TIMEOUT) {
          reject(new Error('Délai dépassé lors de la détection GPS. Réessayez ou choisissez votre ville.'));
          return;
        }
        reject(new Error('Impossible de récupérer votre position pour le moment.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60_000,
      }
    );
  });
}
