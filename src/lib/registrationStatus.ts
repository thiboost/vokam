import type { NavTab } from '../types';

export type EnrollmentBannerKind = 'incomplete_profile' | 'missing_courses';

export interface EnrollmentBannerState {
  kind: EnrollmentBannerKind;
  titleFr: string;
  titleEn: string;
  messageFr: string;
  messageEn: string;
  ctaFr: string;
  ctaEn: string;
}

export function getEnrollmentBannerState(input: {
  isStaffView: boolean;
  registrationLoaded: boolean;
  hasRegistration: boolean;
  enrolledCount: number;
}): EnrollmentBannerState | null {
  if (input.isStaffView || !input.registrationLoaded) {
    return null;
  }

  if (!input.hasRegistration) {
    return {
      kind: 'incomplete_profile',
      titleFr: 'Inscription non finalisée',
      titleEn: 'Registration incomplete',
      messageFr:
        'Complétez votre dossier (informations personnelles, numéro WhatsApp, mot de passe et choix des cours) pour accéder pleinement aux classes, visioconférences et suivis personnalisés.',
      messageEn:
        'Complete your profile (personal details, WhatsApp number, password, and course selection) to unlock full access to classes, live sessions, and personalized tracking.',
      ctaFr: 'Finaliser mon inscription',
      ctaEn: 'Complete registration',
    };
  }

  if (input.enrolledCount <= 0) {
    return {
      kind: 'missing_courses',
      titleFr: 'Aucun cours sélectionné',
      titleEn: 'No courses selected yet',
      messageFr:
        'Votre profil est enregistré, mais il vous reste à choisir au moins un cours pour accéder aux leçons, visioconférences, discussions et devoirs.',
      messageEn:
        'Your profile is saved, but please choose at least one course to access lessons, live sessions, discussions, and homework.',
      ctaFr: 'Choisir mes cours',
      ctaEn: 'Choose my courses',
    };
  }

  return null;
}

export function shouldShowEnrollmentBanner(
  state: EnrollmentBannerState | null,
  activeTab: NavTab
): boolean {
  return state !== null && activeTab !== 'registration';
}
