import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLanguage } from '../contexts/LanguageContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-3 right-3 sm:right-auto sm:left-6 z-50 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-semibold shadow-lg shadow-slate-950/25 print:hidden animate-fade-in-up"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {t(
          'Mode hors ligne — les contenus enregistrés restent accessibles.',
          'Offline mode — saved content remains available.'
        )}
      </span>
    </div>
  );
};
