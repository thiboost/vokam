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
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E4E0D5] dark:border-[#243049] bg-white dark:bg-[#111827] text-[#4E5A70] dark:text-[#A8B3C7] hover:text-[#0D1B32] dark:hover:text-[#F5F3EC] hover:border-[#163E8A] dark:hover:border-[#E5A93C] transition-colors cursor-pointer shrink-0 ${className}`}
      >
        {isDark ? <Sun className="w-4 h-4 text-[#E5A93C]" /> : <Moon className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E4E0D5] dark:border-[#243049] bg-white dark:bg-[#192338] text-xs font-semibold text-[#0D1B32] dark:text-[#F5F3EC] hover:border-[#163E8A] dark:hover:border-[#E5A93C] transition-colors whitespace-nowrap cursor-pointer ${className}`}
    >
      {isDark ? <Sun className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" /> : <Moon className="w-3.5 h-3.5 text-[#4E5A70] shrink-0" />}
      <span>{isDark ? t('Clair', 'Light') : t('Sombre', 'Dark')}</span>
    </button>
  );
}
