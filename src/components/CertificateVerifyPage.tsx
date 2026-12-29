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
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0A0F1A] flex flex-col">
      <header className="h-16 px-5 border-b border-[#E4E0D5] dark:border-[#243049] bg-[#FAF9F5]/95 dark:bg-[#0A0F1A]/95 backdrop-blur-md flex items-center justify-between">
        <button type="button" onClick={onBackHome} className="cursor-pointer">
          <VokamLogo size="md" />
        </button>
        <LanguageToggle compact />
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-[#E4E0D5] dark:border-[#243049] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-sm">
          {loading ? (
            <p className="text-sm text-[#4E5A70] dark:text-[#9CA8BE]">{t('Vérification en cours…', 'Verifying certificate…')}</p>
          ) : isValid && cert ? (
            <>
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
                  {t('Certificat authentique', 'Verified authentic certificate')}
                </p>
                <h1 className="text-2xl font-bold font-display text-[#0D1B32] dark:text-[#F5F3EC]">
                  {cert.studentName}
                </h1>
                <p className="text-sm font-semibold text-[#163E8A] dark:text-[#E5A93C]">
                  {cert.trainingTitle}
                </p>
              </div>
              <div className="text-xs text-[#324057] dark:text-[#D5DBE7] space-y-1.5 bg-[#F2EFE7] dark:bg-[#0D1B32]/80 border border-[#E4E0D5] dark:border-[#243049] p-4 rounded-2xl">
                <p>{t('Code unique', 'Unique code')}: <strong className="font-mono text-[#0D1B32] dark:text-[#F5F3EC]">{cert.code}</strong></p>
                <p>{t('Formateur', 'Instructor')}: <strong className="text-[#0D1B32] dark:text-[#F5F3EC]">{cert.teacherName}</strong></p>
                <p>{t('Date', 'Date')}: <strong className="text-[#0D1B32] dark:text-[#F5F3EC]">{cert.issuedDateIso}</strong></p>
                {cert.scoreOutOf20 !== null && (
                  <p>{t('Note finale', 'Final score')}: <strong className="text-[#0D1B32] dark:text-[#F5F3EC]">{cert.scoreOutOf20}/20</strong></p>
                )}
              </div>
              <button
                type="button"
                onClick={() => downloadCertificatePng(cert, lang)}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {t('Télécharger le certificat (PNG)', 'Download certificate (PNG)')}
              </button>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200/70 dark:border-red-800/60 text-red-700 dark:text-red-300 flex items-center justify-center mx-auto">
                <ShieldX className="w-9 h-9" />
              </div>
              <h1 className="text-2xl font-bold font-display text-[#0D1B32] dark:text-[#F5F3EC]">
                {t('Certificat invalide', 'Invalid certificate')}
              </h1>
              <p className="text-sm text-[#4E5A70] dark:text-[#9CA8BE]">
                {cert?.status === 'revoked'
                  ? t('Ce certificat a été révoqué par un administrateur Vokam.', 'This certificate has been revoked by a Vokam administrator.')
                  : t(`Aucun certificat valide ne correspond au code « ${certCode} ».`, `No valid certificate matches code "${certCode}".`)}
              </p>
            </>
          )}

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#163E8A] hover:text-[#0D1B32] dark:text-[#E5A93C] dark:hover:text-[#f0b952] transition-colors cursor-pointer"
          >
            <Award className="w-4 h-4" />
            {t('Découvrir Vokam', 'Explore Vokam')}
          </button>
        </div>
      </main>
    </div>
  );
}
