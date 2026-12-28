import codingImg from '../assets/images/course_coding_1798203902249.jpg';
import aiImg from '../assets/images/course_ai_1798204411841.jpg';
import editingImg from '../assets/images/course_editing_1798204411297.jpg';
import musicImg from '../assets/images/vokam_cat_music_1798351094057.jpg';
import booksImg from '../assets/images/course_literature_history_1798159768134.jpg';
import languagesImg from '../assets/images/vokam_cat_languages_1798351094816.jpg';
import officeImg from '../assets/images/vokam_cat_office_1798351094605.jpg';
import otherImg from '../assets/images/vokam_cat_other_1798351096546.jpg';

import heroImg from '../assets/images/vokam_hero_1798350706646.jpg';
import callContinuityImg from '../assets/images/vokam_call_continuity_1798351097119.jpg';
import tutoringImg from '../assets/images/vokam_tutoring_1798350706564.jpg';
import practicalImg from '../assets/images/vokam_practical_1798350707420.jpg';
import concoursImg from '../assets/images/vokam_concours_1798350707110.jpg';
import teachersImg from '../assets/images/vokam_teachers_1798350721099.jpg';
import familyImg from '../assets/images/vokam_family_1798350721290.jpg';
import certDeskImg from '../assets/images/vokam_cert_desk_1798351097154.jpg';

export const PRACTICAL_CATEGORY_IMAGES: Record<string, string> = {
  coding: codingImg,
  ai: aiImg,
  editing: editingImg,
  music: musicImg,
  books: booksImg,
  languages: languagesImg,
  office: officeImg,
  other: otherImg,
};

export const VOKAM_EDITORIAL_IMAGES = {
  hero: heroImg,
  callContinuity: callContinuityImg,
  tutoring: tutoringImg,
  practical: practicalImg,
  concours: concoursImg,
  teachers: teachersImg,
  family: familyImg,
  certDesk: certDeskImg,
} as const;

export function getCategoryImage(categoryId?: string): string {
  if (!categoryId) return otherImg;
  return PRACTICAL_CATEGORY_IMAGES[categoryId] || otherImg;
}
