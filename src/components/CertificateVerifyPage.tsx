import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, ShieldX } from 'lucide-react';
import { VokamLogo } from './VokamLogo';
import { LanguageToggle } from './LanguageToggle';
import { useLanguage } from '../contexts/LanguageContext';
import {
  downloadCertificatePng,
  fetchCertificateByCode,
} from '../lib/certificateService';
import type { VokamCertificate } from '../types/vokam';

interface CertificateVerifyPageProps {
  certCode: string;
  onBackHome: () => void;
}

export function CertificateVerifyPage({ certCode, onBackHome }: CertificateVerifyPageProps) {
  const { lang, t } = useLanguage();
  const [cert, setCert] = useState<VokamCertificate | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void fetchCertificateByCode(certCode).then((found) => {
      setCert(found);
      setLoading(false);
    });
  }, [certCode]);

  const isValid = cert && cert.status === 'valid';

  return (
    <div className="min-h-screen bg-[#F5F6FB] dark:bg-slate-950 flex flex-col">
      <header className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
        <button type="button" onClick={onBackHome} className="cursor-pointer">
          <VokamLogo size="md" />
        </button>
        <LanguageToggle compact />
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-sm">
          {loading ? (
            <p className="text-sm text-slate-500">{t('Vérification en cours…', 'Verifying certificate…')}</p>
          ) : isValid && cert ? (
            <>
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  {t('Certificat authentique', 'Verified authentic certificate')}
                </p>
                <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
                  {cert.studentName}
                </h1>
                <p className="text-sm font-semibold text-violet-700 dark:text-violet-300">
                  {cert.trainingTitle}
                </p>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl">
                <p>{t('Code unique', 'Unique code')}: <strong className="font-mono">{cert.code}</strong></p>
                <p>{t('Formateur', 'Instructor')}: <strong>{cert.teacherName}</strong></p>
                <p>{t('Date', 'Date')}: <strong>{cert.issuedDateIso}</strong></p>
                {cert.scoreOutOf20 !== null && (
                  <p>{t('Note finale', 'Final score')}: <strong>{cert.scoreOutOf20}/20</strong></p>
                )}
              </div>
              <button
                type="button"
                onClick={() => downloadCertificatePng(cert, lang)}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {t('Télécharger le certificat (PNG)', 'Download certificate (PNG)')}
              </button>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 flex items-center justify-center mx-auto">
                <ShieldX className="w-9 h-9" />
              </div>
              <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
                {t('Certificat invalide', 'Invalid certificate')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {cert?.status === 'revoked'
                  ? t('Ce certificat a été révoqué par un administrateur Vokam.', 'This certificate has been revoked by a Vokam administrator.')
                  : t(`Aucun certificat valide ne correspond au code « ${certCode} ».`, `No valid certificate matches code "${certCode}".`)}
              </p>
            </>
          )}

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-400 cursor-pointer"
          >
            <Award className="w-4 h-4" />
            {t('Découvrir Vokam', 'Explore Vokam')}
          </button>
        </div>
      </main>
    </div>
  );
}
