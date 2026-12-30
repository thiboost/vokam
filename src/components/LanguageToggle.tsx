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
      className={`inline-flex items-center p-0.5 rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#E0F2FE] dark:bg-[#152D4A] shrink-0 ${className}`}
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
                ? 'bg-white dark:bg-[#0284C7] text-[#0C2340] dark:text-[#38BDF8] shadow-xs'
                : 'text-[#476282] dark:text-slate-400 hover:text-[#0C2340] dark:hover:text-[#F0F9FF]'
            }`}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
