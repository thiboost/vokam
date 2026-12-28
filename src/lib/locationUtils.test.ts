import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleMapsUrl,
  buildOpenStreetMapUrl,
  buildUserLocationPayload,
  filterUserLocations,
  formatAccuracyLabel,
  formatLocationLabel,
  formatRelativeLocationTime,
  isValidCoordinatePair,
} from './locationUtils';
import type { UserLocation } from '../types';

test('validates coordinate bounds and rejects NaN or out-of-range values', () => {
  assert.equal(isValidCoordinatePair(4.0511, 9.7679), true);
  assert.equal(isValidCoordinatePair(-90, 180), true);
  assert.equal(isValidCoordinatePair(91, 0), false);
  assert.equal(isValidCoordinatePair(0, -181), false);
  assert.equal(isValidCoordinatePair(Number.NaN, 9), false);
  assert.equal(isValidCoordinatePair('4.05', 9.7), false);
});

test('builds sanitized UserLocation payload with clamped fields', () => {
  const payload = buildUserLocationPayload({
    uid: ' user_123 ',
    displayName: '  Amina  ',
    role: 'student',
    lat: 4.051123456,
    lng: 9.767912345,
    accuracyMeters: 250000,
    city: ' Douala ',
    neighborhood: 'Akwa',
    country: 'Cameroun',
    source: 'gps',
  });

  assert.equal(payload.uid, 'user_123');
  assert.equal(payload.displayName, 'Amina');
  assert.equal(payload.lat, 4.051123);
  assert.equal(payload.lng, 9.767912);
  assert.equal(payload.accuracyMeters, 100000);
  assert.equal(payload.city, 'Douala');
  assert.equal(payload.sharingEnabled, true);

  assert.throws(() =>
    buildUserLocationPayload({
      uid: 'u1',
      displayName: 'Test',
      role: 'student',
      lat: 120,
      lng: 10,
      source: 'gps',
    })
  );
});

test('builds safe HTTPS external map URLs only for valid coordinates', () => {
  const gm = buildGoogleMapsUrl(4.0511, 9.7679);
  const osm = buildOpenStreetMapUrl(4.0511, 9.7679);
  assert.ok(gm?.startsWith('https://www.google.com/maps?q='));
  assert.ok(osm?.startsWith('https://www.openstreetmap.org/?mlat='));
  assert.equal(buildGoogleMapsUrl(999, 0), null);
  assert.equal(buildOpenStreetMapUrl(0, Number.POSITIVE_INFINITY), null);
});

test('filters, searches, and sorts shared user locations by freshness', () => {
  const list: UserLocation[] = [
    {
      uid: 's1',
      displayName: 'Paul Mbarga',
      role: 'student',
      lat: 4.0511,
      lng: 9.7679,
      accuracyMeters: 42,
      city: 'Douala',
      neighborhood: 'Bonapriso',
      country: 'Cameroun',
      source: 'gps',
      sharingEnabled: true,
      updatedAt: 1000,
    },
    {
      uid: 't1',
      displayName: 'Claire Ndi',
      role: 'teacher',
      lat: 3.848,
      lng: 11.5021,
      accuracyMeters: 0,
      city: 'Yaoundé',
      neighborhood: 'Bastos',
      country: 'Cameroun',
      source: 'manual',
      sharingEnabled: true,
      updatedAt: 5000,
    },
    {
      uid: 's2',
      displayName: 'Hidden User',
      role: 'student',
      lat: 5.47,
      lng: 10.41,
      accuracyMeters: 15,
      city: 'Bafoussam',
      neighborhood: '',
      country: 'Cameroun',
      source: 'gps',
      sharingEnabled: false,
      updatedAt: 9000,
    },
  ];

  const all = filterUserLocations(list, {});
  assert.equal(all.length, 2);
  assert.equal(all[0].uid, 't1');

  const studentsOnly = filterUserLocations(list, { roleFilter: 'student' });
  assert.equal(studentsOnly.length, 1);
  assert.equal(studentsOnly[0].uid, 's1');

  const byCity = filterUserLocations(list, { search: 'bonapriso' });
  assert.equal(byCity.length, 1);
  assert.equal(byCity[0].uid, 's1');

  const bySource = filterUserLocations(list, { sourceFilter: 'manual' });
  assert.equal(bySource.length, 1);
  assert.equal(bySource[0].uid, 't1');
});

test('formats labels, accuracy, and relative timestamps cleanly', () => {
  assert.equal(
    formatLocationLabel({ neighborhood: 'Akwa', city: 'Douala', country: 'Cameroun', lat: 4.05, lng: 9.76 }),
    'Akwa, Douala, Cameroun'
  );
  assert.equal(formatAccuracyLabel(45, 'gps', 'fr'), '± 45 m');
  assert.equal(formatAccuracyLabel(2400, 'gps', 'en'), '± 2.4 km');
  assert.equal(formatAccuracyLabel(0, 'manual', 'fr'), 'Ville manuelle');
  assert.equal(formatRelativeLocationTime(1000, 1000 + 5 * 60_000, 'fr'), 'Il y a 5 min');
  assert.equal(formatRelativeLocationTime(1000, 1000 + 2 * 3600_000, 'en'), '2h ago');
});
