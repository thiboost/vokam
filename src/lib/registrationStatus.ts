import type { NavTab } from '../types';

export type EnrollmentBannerKind = 'incomplete_profile';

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
      titleFr: 'Vérifiez votre compte pour commencer',
      titleEn: 'Verify your account to get started',
      messageFr:
        'Finalisez votre inscription avec votre photo, votre numéro et la photo de votre CNI (sans attente d’admin). Vous pourrez ensuite consulter les annonces, les cours en cours et rejoindre ceux de votre choix.',
      messageEn:
        'Complete your registration with your photo, national ID (CNI) number, and ID photo (no admin approval needed). You can then browse announcements, ongoing courses, and join anytime.',
      ctaFr: 'Finaliser mon inscription',
      ctaEn: 'Complete registration',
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
