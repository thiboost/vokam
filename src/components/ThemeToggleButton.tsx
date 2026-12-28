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
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer shrink-0 ${className}`}
      >
        {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#182036] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 dark:hover:border-violet-500 transition-colors whitespace-nowrap cursor-pointer ${className}`}
    >
      {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" /> : <Moon className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
      <span>{isDark ? t('Clair', 'Light') : t('Sombre', 'Dark')}</span>
    </button>
  );
}
