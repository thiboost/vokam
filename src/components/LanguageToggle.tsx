import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';

interface LanguageToggleProps {
  compact?: boolean;
  onAfterChange?: (next: 'fr' | 'en') => void;
  className?: string;
}

export function LanguageToggle({ compact = false, onAfterChange, className = '' }: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  const handleSelect = (next: 'fr' | 'en') => {
    if (next === lang) return;
    setLang(next);
    onAfterChange?.(next);
  };

  return (
    <div
      data-no-translate
      role="group"
      aria-label="Language / Langue"
      className={`inline-flex items-center p-0.5 rounded-lg border border-[#E3E6F0] dark:border-[#222B45] bg-[#EFF1F8] dark:bg-[#182036] shrink-0 ${className}`}
    >
      {(['fr', 'en'] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            onClick={() => handleSelect(code)}
            className={`${
              compact ? 'px-2 py-1 text-[11px] min-h-[28px]' : 'px-2.5 py-1 text-xs min-h-[32px]'
            } font-semibold rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
              active
                ? 'bg-white dark:bg-[#0E1325] text-blue-700 dark:text-violet-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
