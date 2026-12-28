import type { LocationSource, UserLocation, UserRole } from '../types';

export interface CityPreset {
  id: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

/** Preset city coordinates used when a user prefers manual selection instead of GPS. */
export const CITY_PRESETS: CityPreset[] = [
  { id: 'douala', city: 'Douala', country: 'Cameroun', lat: 4.0511, lng: 9.7679 },
  { id: 'yaounde', city: 'Yaoundé', country: 'Cameroun', lat: 3.848, lng: 11.5021 },
  { id: 'bafoussam', city: 'Bafoussam', country: 'Cameroun', lat: 5.4778, lng: 10.4176 },
  { id: 'garoua', city: 'Garoua', country: 'Cameroun', lat: 9.3014, lng: 13.3977 },
  { id: 'bamenda', city: 'Bamenda', country: 'Cameroun', lat: 5.9597, lng: 10.146 },
  { id: 'buea', city: 'Buea', country: 'Cameroun', lat: 4.1527, lng: 9.241 },
  { id: 'kribi', city: 'Kribi', country: 'Cameroun', lat: 2.9373, lng: 9.9077 },
  { id: 'abidjan', city: 'Abidjan', country: "Côte d'Ivoire", lat: 5.3599, lng: -4.0083 },
  { id: 'dakar', city: 'Dakar', country: 'Sénégal', lat: 14.7167, lng: -17.4677 },
  { id: 'libreville', city: 'Libreville', country: 'Gabon', lat: 0.4162, lng: 9.4673 },
  { id: 'kinshasa', city: 'Kinshasa', country: 'RD Congo', lat: -4.4419, lng: 15.2663 },
  { id: 'paris', city: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522 },
];

export const MAX_LOCATION_TEXT = 80;
export const MAX_ACCURACY_METERS = 100000;

export function isValidCoordinatePair(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function clampAccuracy(accuracy: unknown): number {
  if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy < 0) return 0;
  return Math.min(Math.round(accuracy), MAX_ACCURACY_METERS);
}

export function cleanLocationText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_LOCATION_TEXT);
}

export function buildUserLocationPayload(input: {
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
}): Omit<UserLocation, 'updatedAt'> {
  if (!isValidCoordinatePair(input.lat, input.lng)) {
    throw new Error('Coordonnées géographiques invalides.');
  }
  const lat = Number(input.lat.toFixed(6));
  const lng = Number(input.lng.toFixed(6));
  const displayName = cleanLocationText(input.displayName) || 'Utilisateur';

  return {
    uid: input.uid.trim(),
    displayName,
    role: input.role === 'teacher' ? 'teacher' : 'student',
    lat,
    lng,
    accuracyMeters: clampAccuracy(input.accuracyMeters ?? 0),
    city: cleanLocationText(input.city),
    neighborhood: cleanLocationText(input.neighborhood),
    country: cleanLocationText(input.country),
    source: input.source === 'manual' ? 'manual' : 'gps',
    sharingEnabled: true,
  };
}

export function buildGoogleMapsUrl(lat: number, lng: number): string | null {
  if (!isValidCoordinatePair(lat, lng)) return null;
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return `https://www.google.com/maps?q=${encodeURIComponent(`${latStr},${lngStr}`)}`;
}

export function buildOpenStreetMapUrl(lat: number, lng: number): string | null {
  if (!isValidCoordinatePair(lat, lng)) return null;
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(latStr)}&mlon=${encodeURIComponent(lngStr)}#map=14/${latStr}/${lngStr}`;
}

export function formatCoordinates(lat: number, lng: number): string {
  if (!isValidCoordinatePair(lat, lng)) return '—';
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

export function formatLocationLabel(loc: Pick<UserLocation, 'neighborhood' | 'city' | 'country' | 'lat' | 'lng'>): string {
  const parts = [loc.neighborhood, loc.city, loc.country]
    .map((p) => cleanLocationText(p))
    .filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return formatCoordinates(loc.lat, loc.lng);
}

export function formatAccuracyLabel(accuracyMeters: number, source: LocationSource, lang: 'fr' | 'en'): string {
  if (source === 'manual') {
    return lang === 'en' ? 'Manual city' : 'Ville manuelle';
  }
  if (!Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return 'GPS';
  }
  if (accuracyMeters >= 1000) {
    return `± ${(accuracyMeters / 1000).toFixed(1)} km`;
  }
  return `± ${Math.round(accuracyMeters)} m`;
}

export function getLocationTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    const ms = (ts as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: number }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function formatRelativeLocationTime(ts: unknown, nowMs: number, lang: 'fr' | 'en'): string {
  const ms = getLocationTimestampMs(ts);
  if (ms <= 0) return lang === 'en' ? 'Just now' : 'À l’instant';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return lang === 'en' ? 'Just now' : 'À l’instant';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'en' ? `${diffMin}m ago` : `Il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return lang === 'en' ? `${diffH}h ago` : `Il y a ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return lang === 'en' ? `${diffD}d ago` : `Il y a ${diffD} j`;
}

export function filterUserLocations(
  locations: UserLocation[],
  options: {
    search?: string;
    roleFilter?: 'all' | UserRole;
    sourceFilter?: 'all' | LocationSource;
  }
): UserLocation[] {
  const needle = (options.search || '').trim().toLowerCase();
  const roleFilter = options.roleFilter || 'all';
  const sourceFilter = options.sourceFilter || 'all';

  return locations
    .filter((loc) => loc.sharingEnabled && isValidCoordinatePair(loc.lat, loc.lng))
    .filter((loc) => (roleFilter === 'all' ? true : loc.role === roleFilter))
    .filter((loc) => (sourceFilter === 'all' ? true : loc.source === sourceFilter))
    .filter((loc) => {
      if (!needle) return true;
      const haystack = `${loc.displayName} ${loc.city} ${loc.neighborhood} ${loc.country}`.toLowerCase();
      return haystack.includes(needle);
    })
    .sort((a, b) => getLocationTimestampMs(b.updatedAt) - getLocationTimestampMs(a.updatedAt));
}

export function getMapDefaultCenter(locations: UserLocation[]): { lat: number; lng: number; zoom: number } {
  const valid = locations.filter((l) => isValidCoordinatePair(l.lat, l.lng));
  if (valid.length === 0) {
    // Cameroon / Central Africa default overview
    return { lat: 4.5, lng: 10.6, zoom: 6 };
  }
  if (valid.length === 1) {
    return { lat: valid[0].lat, lng: valid[0].lng, zoom: 13 };
  }
  const avgLat = valid.reduce((sum, l) => sum + l.lat, 0) / valid.length;
  const avgLng = valid.reduce((sum, l) => sum + l.lng, 0) / valid.length;
  return { lat: avgLat, lng: avgLng, zoom: 7 };
}
