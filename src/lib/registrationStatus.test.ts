import test from 'node:test';
import assert from 'node:assert/strict';
import { getEnrollmentBannerState, shouldShowEnrollmentBanner } from './registrationStatus';

test('hides banner for staff or while registration is still loading', () => {
  assert.equal(
    getEnrollmentBannerState({
      isStaffView: true,
      registrationLoaded: true,
      hasRegistration: false,
      enrolledCount: 0,
    }),
    null
  );

  assert.equal(
    getEnrollmentBannerState({
      isStaffView: false,
      registrationLoaded: false,
      hasRegistration: false,
      enrolledCount: 0,
    }),
    null
  );
});

test('returns incomplete_profile banner when student dossier is missing', () => {
  const state = getEnrollmentBannerState({
    isStaffView: false,
    registrationLoaded: true,
    hasRegistration: false,
    enrolledCount: 0,
  });

  assert.ok(state);
  assert.equal(state.kind, 'incomplete_profile');
  assert.equal(state.ctaFr, 'Finaliser mon inscription');
  assert.equal(shouldShowEnrollmentBanner(state, 'overview'), true);
  assert.equal(shouldShowEnrollmentBanner(state, 'registration'), false);
});

test('returns missing_courses banner when dossier exists without enrolled courses', () => {
  const state = getEnrollmentBannerState({
    isStaffView: false,
    registrationLoaded: true,
    hasRegistration: true,
    enrolledCount: 0,
  });

  assert.ok(state);
  assert.equal(state.kind, 'missing_courses');
  assert.equal(state.ctaFr, 'Choisir mes cours');
  assert.equal(shouldShowEnrollmentBanner(state, 'courses'), true);
});

test('returns null once student has both profile and at least one course', () => {
  const state = getEnrollmentBannerState({
    isStaffView: false,
    registrationLoaded: true,
    hasRegistration: true,
    enrolledCount: 2,
  });

  assert.equal(state, null);
  assert.equal(shouldShowEnrollmentBanner(state, 'overview'), false);
});
