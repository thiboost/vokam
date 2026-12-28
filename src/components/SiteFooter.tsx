import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  HelpCircle,
  Mail,
  MessageCircle,
  Search,
  Shield,
  X,
} from 'lucide-react';
import { VokamLogo } from './VokamLogo';
import { useLanguage, type AppLanguage } from '../contexts/LanguageContext';

type FooterModalType = 'legal' | 'privacy' | 'terms' | 'support' | 'faq' | null;

interface SiteFooterProps {
  variant?: 'public' | 'app';
}

const SUPPORT_EMAIL = 'support@vokam.app';
const SUPPORT_WHATSAPP = '+237 690 37 64 52';
const SUPPORT_WHATSAPP_DIGITS = '237690376452';

const COPY: Record<
  AppLanguage,
  {
    rights: string;
    tagline: string;
    legal: string;
    privacy: string;
    terms: string;
    support: string;
    faq: string;
    follow: string;
    languageLabel: string;
    close: string;
    copy: string;
    copied: string;
    emailSupport: string;
    whatsappSupport: string;
    whatsappHint: string;
    emailHint: string;
    openWhatsApp: string;
    sendEmail: string;
    supportTitle: string;
    supportIntro: string;
    faqTitle: string;
    faqSearchPlaceholder: string;
    faqEmpty: string;
    socialNote: string;
    hours: string;
    legalSections: Array<{ title: string; body: string }>;
    privacySections: Array<{ title: string; body: string }>;
    termsSections: Array<{ title: string; body: string }>;
    faqItems: Array<{ q: string; a: string }>;
  }
> = {
  fr: {
    rights: '© 2027 Vokam. Tous droits réservés.',
    tagline: 'Même sans internet, le cours continue, et vous ne payez que le temps enseigné.',
    legal: 'Mentions légales',
    privacy: 'Confidentialité',
    terms: 'Conditions',
    support: 'Support & contact',
    faq: 'Aide & FAQ',
    follow: 'Réseaux',
    languageLabel: 'Langue',
    close: 'Fermer',
    copy: 'Copier',
    copied: 'Copié',
    emailSupport: 'Assistance par e-mail',
    whatsappSupport: 'Assistance WhatsApp',
    whatsappHint: 'Réponse rapide pour les étudiants et enseignants.',
    emailHint: 'Pour les questions de compte, facturation ou bugs.',
    openWhatsApp: 'Écrire sur WhatsApp',
    sendEmail: 'Envoyer un e-mail',
    supportTitle: 'Support & contact Vokam',
    supportIntro:
      'Notre équipe vous accompagne dans la prise en main des cours, de la visioconférence et de Assistant IA Vokam.',
    faqTitle: 'Centre d’aide & FAQ',
    faqSearchPlaceholder: 'Rechercher une question…',
    faqEmpty: 'Aucune question ne correspond à votre recherche.',
    socialNote: 'Retrouvez les actualités, tutoriels et nouveaux modules Vokam.',
    hours: 'Horaires d’assistance : lun. – sam., 08h00 – 20h00 (UTC+1).',
    legalSections: [
      {
        title: 'Éditeur de la plateforme',
        body: 'Vokam — Plateforme éducative interactive dédiée à l’IA, la programmation, le montage vidéo, la cybersécurité et le pentesting.',
      },
      {
        title: 'Directeur de publication & contact',
        body: `Équipe pédagogique Vokam. Pour toute demande officielle ou technique, écrivez à ${SUPPORT_EMAIL}.`,
      },
      {
        title: 'Propriété intellectuelle',
        body: 'Les supports de cours, exercices pratiques, identité visuelle et exports générés via Vokam sont réservés à un usage pédagogique personnel ou en classe. Toute reproduction commerciale non autorisée est interdite.',
      },
      {
        title: 'Hébergement & sécurité',
        body: 'Les données applicatives sont hébergées sur une infrastructure cloud sécurisée avec contrôle d’accès par rôle (Administration, Enseignant, Étudiant) et chiffrement en transit.',
      },
    ],
    privacySections: [
      {
        title: 'Données collectées',
        body: 'Nous collectons uniquement les informations nécessaires au fonctionnement pédagogique : identité, adresse e-mail, rôle, inscriptions aux cours, progression et évaluations.',
      },
      {
        title: 'Cloisonnement des espaces',
        body: 'Chaque utilisateur accède strictement aux données correspondant à son rôle. Un étudiant ne peut jamais consulter les données privées d’un autre étudiant ni les outils d’administration.',
      },
      {
        title: 'Conversations Assistant IA Vokam',
        body: 'Vous gardez le contrôle sur vos échanges avec Assistant IA Vokam : vous pouvez les exporter en PDF ou Markdown ou les effacer à tout moment depuis les Paramètres.',
      },
      {
        title: 'Protection par schéma de dessin',
        body: 'Lorsque vous activez le verrouillage par dessin, seule une empreinte cryptographique salée (PBKDF2-SHA256) est stockée — jamais votre tracé en clair.',
      },
      {
        title: 'Vos droits',
        body: `Vous pouvez demander l’accès, la rectification ou la suppression de vos données personnelles à tout moment en contactant ${SUPPORT_EMAIL}.`,
      },
    ],
    termsSections: [
      {
        title: 'Usage pédagogique',
        body: 'Vokam est destiné à l’apprentissage encadré. Les ateliers de cybersécurité et de pentesting doivent exclusivement être pratiqués dans les simulations intégrées ou avec autorisation explicite.',
      },
      {
        title: 'Comptes & confidentialité',
        body: 'Chaque membre est responsable de la confidentialité de son compte Google et de son schéma de déverrouillage éventuel.',
      },
      {
        title: 'Bonne conduite en visioconférence et discussions',
        body: 'Le respect mutuel est obligatoire dans les classes en direct, les discussions simultanées et les tableaux collaboratifs. L’enseignant modère les échanges de sa classe.',
      },
      {
        title: 'Assistance IA & vérification',
        body: 'Assistant IA Vokam facilite la révision et la préparation de cours. Les contenus générés doivent être relus avec esprit critique et validés par l’enseignant pour les évaluations officielles.',
      },
    ],
    faqItems: [
      {
        q: 'Comment rejoindre une classe en visioconférence ?',
        a: 'Ouvrez l’onglet Cours, sélectionnez votre classe puis cliquez sur « Visioconférence » (ou « Tronc commun » lorsqu’un regroupement est actif). Tout fonctionne directement dans Vokam sans application externe.',
      },
      {
        q: 'Comment configurer le schéma de déverrouillage par dessin ?',
        a: 'Cliquez sur l’icône Paramètres dans la barre latérale (ou le menu mobile), ouvrez la section Sécurité puis tracez et confirmez votre schéma 3×3 personnel.',
      },
      {
        q: 'Puis-je gérer mes conversations avec Assistant IA Vokam ?',
        a: 'Oui. Vous pouvez les exporter en PDF ou Markdown, ou effacer votre historique à tout moment depuis l’onglet Assistant IA ou les Paramètres.',
      },
      {
        q: 'Comment exporter les notes de cours en PDF ou Markdown ?',
        a: 'Dans l’onglet Cours, utilisez le bouton « Exporter le cours » pour récupérer tous les chapitres, ou « Exporter la leçon » pour un seul chapitre. Dans Assistant IA Vokam, cliquez sur « Exporter » ou sur les boutons PDF/MD d’une réponse.',
      },
      {
        q: 'Comment passer le test de niveau ?',
        a: 'Les étudiants peuvent lancer le test diagnostique de 5 questions depuis leur espace Cours via le bouton « Test de niveau ». Le score apparaît automatiquement dans le carnet de suivi de l’enseignant.',
      },
      {
        q: 'Un étudiant peut-il voir les données des autres ?',
        a: 'Non. Les espaces Administration, Enseignant et Étudiant sont strictement isolés par des règles de sécurité côté serveur et base de données.',
      },
    ],
  },
  en: {
    rights: '© 2027 Vokam. All rights reserved.',
    tagline: 'Even without internet, the lesson goes on, and you only pay for the time actually taught.',
    legal: 'Legal Notice',
    privacy: 'Privacy',
    terms: 'Terms',
    support: 'Support & Contact',
    faq: 'Help & FAQ',
    follow: 'Social',
    languageLabel: 'Language',
    close: 'Close',
    copy: 'Copy',
    copied: 'Copied',
    emailSupport: 'Email Support',
    whatsappSupport: 'WhatsApp Support',
    whatsappHint: 'Quick assistance for students and teachers.',
    emailHint: 'For account help, questions, or bug reports.',
    openWhatsApp: 'Message on WhatsApp',
    sendEmail: 'Send an email',
    supportTitle: 'Vokam Support & Contact',
    supportIntro:
      'Our team helps you get the most out of courses, live video classrooms, and Vokam AI Assistant.',
    faqTitle: 'Help Center & FAQ',
    faqSearchPlaceholder: 'Search a question…',
    faqEmpty: 'No matching questions found.',
    socialNote: 'Follow Vokam for updates, tutorials, and new modules.',
    hours: 'Support hours: Mon – Sat, 08:00 – 20:00 (UTC+1).',
    legalSections: [
      {
        title: 'Publisher',
        body: 'Vokam — Interactive learning platform covering AI, programming, video editing, cybersecurity, and pentesting.',
      },
      {
        title: 'Contact',
        body: `Vokam Teaching Team. For official or technical inquiries, email ${SUPPORT_EMAIL}.`,
      },
      {
        title: 'Intellectual Property',
        body: 'Course materials, interactive labs, brand assets, and exported notes are reserved for educational use. Unauthorized commercial redistribution is prohibited.',
      },
      {
        title: 'Hosting & Security',
        body: 'Application data is hosted on secured cloud infrastructure with strict role-based access control (Admin, Teacher, Student) and encryption in transit.',
      },
    ],
    privacySections: [
      {
        title: 'Data Collected',
        body: 'We collect only the information needed for learning: identity, email address, role, course enrollments, progress, and assessments.',
      },
      {
        title: 'Workspace Isolation',
        body: 'Each user only accesses data permitted for their role. Students cannot view other students’ private records or admin tools.',
      },
      {
        title: 'Vokam AI Assistant History',
        body: 'You stay in control of your Vokam AI Assistant conversations: export them to PDF or Markdown or clear them anytime in Settings.',
      },
      {
        title: 'Drawing Pattern Lock',
        body: 'When enabled, only a salted cryptographic hash (PBKDF2-SHA256) of your drawing pattern is stored — never the raw pattern.',
      },
      {
        title: 'Your Rights',
        body: `You may request access, correction, or deletion of your personal data at any time via ${SUPPORT_EMAIL}.`,
      },
    ],
    termsSections: [
      {
        title: 'Educational Use',
        body: 'Vokam is built for guided education. Cybersecurity and pentesting exercises must only be practiced inside built-in simulations or with explicit authorization.',
      },
      {
        title: 'Account Security',
        body: 'Every member is responsible for protecting their Google account and optional drawing pattern lock.',
      },
      {
        title: 'Classroom Conduct',
        body: 'Respectful behavior is required in live video rooms, discussions, and collaborative whiteboards. Teachers moderate their classes.',
      },
      {
        title: 'AI Assistance',
        body: 'Vokam AI Assistant supports studying and lesson prep. Generated answers should be reviewed carefully and validated by teachers for formal grading.',
      },
    ],
    faqItems: [
      {
        q: 'How do I join a live video classroom?',
        a: 'Open the Courses tab, pick your class, and click the video room button (or Common Core when enabled). Everything runs directly inside Vokam.',
      },
      {
        q: 'How do I enable the drawing pattern lock?',
        a: 'Click the Settings gear icon in the sidebar or mobile menu, open Security, then draw and confirm your personal 3×3 pattern.',
      },
      {
        q: 'Can I manage my Vokam AI Assistant conversations?',
        a: 'Yes. You can export them as PDF or Markdown, or clear your history anytime from Vokam AI Assistant or Settings.',
      },
      {
        q: 'How do I export course notes to PDF or Markdown?',
        a: 'In Courses, use "Exporter le cours" for all chapters or "Exporter la leçon" for one chapter. In Vokam AI Assistant, use "Exporter" or the quick PDF/MD buttons on each reply.',
      },
      {
        q: 'How do I take the placement level test?',
        a: 'Students can start the 5-question diagnostic test from the Courses tab. Scores appear directly in the teacher’s gradebook.',
      },
      {
        q: 'Can one student access another student’s data?',
        a: 'No. Admin, Teacher, and Student workspaces are isolated with server-side and database security rules.',
      },
    ],
  },
};

function SocialLinks({ label }: { label: string }) {
  const socials = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/${SUPPORT_WHATSAPP_DIGITS}`,
      hoverClass: 'hover:text-emerald-600 dark:hover:text-emerald-400',
      svg: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M12.04 2a9.9 9.9 0 0 0-8.44 15.1L2 22l5.05-1.56A9.9 9.9 0 1 0 12.04 2Zm5.78 14.07c-.24.68-1.4 1.3-1.93 1.38-.5.08-1.13.11-1.82-.11a16.8 16.8 0 0 1-1.65-.61c-2.9-1.25-4.8-4.2-4.95-4.4-.15-.2-1.18-1.57-1.18-3 0-1.42.75-2.12 1.02-2.41.27-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.2-.15.31-.29.48-.15.17-.31.38-.44.51-.15.15-.3.3-.13.6.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.3.14.47.12.64-.07.17-.2.74-.86.94-1.16.2-.29.4-.24.66-.14.27.1 1.7.8 1.99.95.29.14.48.21.55.33.07.12.07.7-.17 1.38Z" />
        </svg>
      ),
    },
    {
      name: 'YouTube',
      href: 'https://www.youtube.com',
      hoverClass: 'hover:text-blue-700 dark:hover:text-blue-400',
      svg: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
        </svg>
      ),
    },
    {
      name: 'LinkedIn',
      href: 'https://www.linkedin.com',
      hoverClass: 'hover:text-blue-700 dark:hover:text-blue-400',
      svg: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm7 0h3.8v1.7h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6.1V21h-4v-5.5c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V21h-4V9Z" />
        </svg>
      ),
    },
    {
      name: 'GitHub',
      href: 'https://github.com',
      hoverClass: 'hover:text-slate-900 dark:hover:text-white',
      svg: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.7-1.3-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z" />
        </svg>
      ),
    },
    {
      name: 'Instagram',
      href: 'https://www.instagram.com',
      hoverClass: 'hover:text-pink-600 dark:hover:text-pink-400',
      svg: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.9c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.2.4-1.3.1-1.6.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.2-.1-1.3-.1-1.6-.1-4.9s0-3.6.1-4.9c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.2-.4 1.3-.1 1.6-.1 4.9-.1Zm0 3.5a6.3 6.3 0 1 0 0 12.6 6.3 6.3 0 0 0 0-12.6Zm0 10.4a4.1 4.1 0 1 1 0-8.2 4.1 4.1 0 0 1 0 8.2Zm6.6-10.7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="flex items-center gap-1.5" aria-label={label}>
      {socials.map((s) => (
        <a
          key={s.name}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          title={s.name}
          aria-label={s.name}
          className={`w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${s.hoverClass}`}
        >
          {s.svg}
        </a>
      ))}
    </div>
  );
}

export function SiteFooter({ variant = 'public' }: SiteFooterProps) {
  const { lang } = useLanguage();
  const t = COPY[lang];
  const [openModal, setOpenModal] = useState<FooterModalType>(null);
  const [copiedKey, setCopiedKey] = useState<'email' | 'whatsapp' | null>(null);
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  useEffect(() => {
    if (!openModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenModal(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openModal]);

  const handleCopy = async (text: string, key: 'email' | 'whatsapp') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const filteredFaq = t.faqItems.filter((item) => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return true;
    return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
  });

  const linkBtnClass =
    'text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap';

  const modalSections =
    openModal === 'legal'
      ? { title: t.legal, sections: t.legalSections }
      : openModal === 'privacy'
        ? { title: t.privacy, sections: t.privacySections }
        : openModal === 'terms'
          ? { title: t.terms, sections: t.termsSections }
          : null;

  return (
    <>
      <footer
        className={
          variant === 'public'
            ? 'border-t border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#0D111E]'
            : 'mt-14 pt-6 pb-2 border-t border-[#E3E6F0] dark:border-[#222B45] print:hidden'
        }
      >
        <div
          className={
            variant === 'public'
              ? 'max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-6'
              : 'space-y-4'
          }
        >
          {/* Top row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex flex-wrap items-center gap-3">
              {variant === 'public' && <VokamLogo size="sm" />}
              {variant === 'public' && (
                <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">
                  ·
                </span>
              )}
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t.rights}
              </span>
            </div>

            {/* Links */}
            <nav
              aria-label={lang === 'fr' ? 'Liens de pied de page' : 'Footer links'}
              className="flex flex-wrap items-center gap-x-5 gap-y-2"
            >
              <button type="button" onClick={() => setOpenModal('legal')} className={linkBtnClass}>
                {t.legal}
              </button>
              <button type="button" onClick={() => setOpenModal('privacy')} className={linkBtnClass}>
                {t.privacy}
              </button>
              <button type="button" onClick={() => setOpenModal('terms')} className={linkBtnClass}>
                {t.terms}
              </button>
              <button
                type="button"
                onClick={() => setOpenModal('faq')}
                className={`${linkBtnClass} inline-flex items-center gap-1`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{t.faq}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpenModal('support')}
                className={`${linkBtnClass} inline-flex items-center gap-1`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{t.support}</span>
              </button>
            </nav>
          </div>

          {/* Bottom row */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.tagline}</p>

            <div className="flex flex-wrap items-center gap-4">
              <SocialLinks label={t.follow} />
            </div>
          </div>
        </div>
      </footer>

      {/* Modal overlay */}
      {openModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenModal(null);
          }}
        >
          <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            {/* Modal header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                  {openModal === 'faq' ? (
                    <HelpCircle className="w-4 h-4" />
                  ) : openModal === 'support' ? (
                    <MessageCircle className="w-4 h-4" />
                  ) : (
                    <Shield className="w-4 h-4" />
                  )}
                </span>
                <h3 className="text-base font-semibold font-display text-slate-900 dark:text-white truncate">
                  {modalSections
                    ? modalSections.title
                    : openModal === 'support'
                      ? t.supportTitle
                      : t.faqTitle}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.close}
                onClick={() => setOpenModal(null)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {modalSections && (
                <div className="space-y-4">
                  {modalSections.sections.map((section) => (
                    <div key={section.title} className="space-y-1">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {section.title}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {section.body}
                      </p>
                    </div>
                  ))}
                  <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    {t.rights}
                  </p>
                </div>
              )}

              {openModal === 'support' && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t.supportIntro}
                  </p>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-800/40">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Mail className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {t.emailSupport}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{t.emailHint}</p>
                          <p className="text-sm font-mono text-blue-700 dark:text-blue-300 mt-1 break-all">
                            {SUPPORT_EMAIL}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(SUPPORT_EMAIL, 'email')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        {copiedKey === 'email' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'email' ? t.copied : t.copy}</span>
                      </button>
                    </div>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}?subject=Support%20Vokam`}
                      className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{t.sendEmail}</span>
                    </a>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-800/40">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {t.whatsappSupport}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{t.whatsappHint}</p>
                          <p className="text-sm font-mono text-emerald-700 dark:text-emerald-300 mt-1">
                            {SUPPORT_WHATSAPP}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(SUPPORT_WHATSAPP, 'whatsapp')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        {copiedKey === 'whatsapp' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'whatsapp' ? t.copied : t.copy}</span>
                      </button>
                    </div>
                    <a
                      href={`https://wa.me/${SUPPORT_WHATSAPP_DIGITS}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{t.openWhatsApp}</span>
                    </a>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.hours}</p>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t.socialNote}</span>
                    <SocialLinks label={t.follow} />
                  </div>
                </div>
              )}

              {openModal === 'faq' && (
                <div className="space-y-4">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={faqQuery}
                      onChange={(e) => setFaqQuery(e.target.value)}
                      placeholder={t.faqSearchPlaceholder}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  {filteredFaq.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                      {t.faqEmpty}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {filteredFaq.map((item, idx) => {
                        const expanded = openFaqIdx === idx;
                        return (
                          <div
                            key={item.q}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                          >
                            <button
                              type="button"
                              aria-expanded={expanded}
                              onClick={() => setOpenFaqIdx(expanded ? null : idx)}
                              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                            >
                              <span>{item.q}</span>
                              <ChevronDown
                                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                                  expanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {expanded && (
                              <div className="px-4 pb-3.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                                {item.a}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
