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
      className={`inline-flex items-center p-0.5 rounded-lg border border-[#E4E0D5] dark:border-[#243049] bg-[#F2EFE7] dark:bg-[#192338] shrink-0 ${className}`}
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
                ? 'bg-white dark:bg-[#0D1B32] text-[#0D1B32] dark:text-[#E5A93C] shadow-xs'
                : 'text-[#4E5A70] dark:text-slate-400 hover:text-[#0D1B32] dark:hover:text-[#F5F3EC]'
            }`}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
