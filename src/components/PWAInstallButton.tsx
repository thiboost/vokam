import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../contexts/LanguageContext';
import { VokamLogo } from './VokamLogo';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sidebar' | 'banner';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`w-full flex items-center justify-center gap-2 h-9 px-3 rounded-lg bg-gradient-to-r from-blue-700 to-violet-700 hover:from-blue-800 hover:to-violet-800 text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${className}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t("Installer l'application", 'Install app')}</span>
        </button>
      ) : variant === 'banner' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-700 to-violet-700 hover:from-blue-800 hover:to-violet-800 text-white transition-all cursor-pointer text-left ${className}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold leading-tight truncate">
                {t('Installer Vokam sur votre téléphone', 'Install Vokam on your phone')}
              </p>
              <p className="text-[11px] text-blue-100 leading-tight truncate mt-0.5">
                {t('Accès rapide & mode hors ligne', 'Fast launch & offline access')}
              </p>
            </div>
          </div>
          <Download className="w-4 h-4 shrink-0" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label={t("Installer l'application Vokam", 'Install Vokam app')}
          title={t("Installer l'application Vokam", 'Install Vokam app')}
          className={`inline-flex items-center justify-center gap-1.5 h-9 min-w-[36px] px-2.5 sm:px-3 rounded-lg border border-blue-200 dark:border-violet-800/70 bg-blue-50 dark:bg-violet-950/50 text-blue-800 dark:text-violet-200 hover:bg-blue-100 dark:hover:bg-violet-900/50 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{t('Installer', 'Install')}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={t('Installer Vokam sur iPhone / iPad', 'Install Vokam on iPhone / iPad')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSGuide(false);
          }}
        >
          <div className="w-full sm:max-w-sm bg-white dark:bg-[#111626] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[#E3E6F0] dark:border-[#222B45] p-6 pb-safe space-y-5 animate-modal-pop">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <VokamLogo size="md" />
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {t('Ajouter Vokam à l’écran d’accueil', 'Add Vokam to Home Screen')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t('Fermer', 'Close')}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#182036] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-violet-950/50 text-blue-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <span>
                  {t(
                    'Appuyez sur le bouton Partager dans la barre Safari.',
                    'Tap the Share button in the Safari toolbar.'
                  )}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-violet-950/50 text-blue-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <span>
                  {t(
                    'Faites défiler puis choisissez « Sur l’écran d’accueil ».',
                    'Scroll down and choose “Add to Home Screen”.'
                  )}
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {t('Compris', 'Got it')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
