import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggleButton({ compact = false, className = '' }: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useTheme();
  const { t } = useLanguage();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? t('Passer en mode clair', 'Switch to light mode') : t('Passer en mode sombre', 'Switch to dark mode')}
        title={isDark ? t('Mode clair', 'Light mode') : t('Mode sombre', 'Dark mode')}
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] text-[#476282] dark:text-[#93B4D8] hover:text-[#0C2340] dark:hover:text-[#F0F9FF] hover:border-[#0284C7] dark:hover:border-[#38BDF8] transition-colors cursor-pointer shrink-0 ${className}`}
      >
        {isDark ? <Sun className="w-4 h-4 text-[#38BDF8]" /> : <Moon className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#152D4A] text-xs font-semibold text-[#0C2340] dark:text-[#F0F9FF] hover:border-[#0284C7] dark:hover:border-[#38BDF8] transition-colors whitespace-nowrap cursor-pointer ${className}`}
    >
      {isDark ? <Sun className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" /> : <Moon className="w-3.5 h-3.5 text-[#476282] shrink-0" />}
      <span>{isDark ? t('Clair', 'Light') : t('Sombre', 'Dark')}</span>
    </button>
  );
}
