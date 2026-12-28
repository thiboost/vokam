import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileCode, FileText } from 'lucide-react';

interface ExportOption {
  label: string;
  hint?: string;
  format: 'pdf' | 'md';
  onSelect: () => void;
}

interface ExportMenuButtonProps {
  label?: string;
  options: ExportOption[];
  disabled?: boolean;
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
}

export function ExportMenuButton({
  label = 'Exporter',
  options,
  disabled = false,
  align = 'right',
  size = 'md',
}: ExportMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const sizeClass =
    size === 'sm'
      ? 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg'
      : 'min-h-[44px] px-3.5 py-2.5 text-xs rounded-xl';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${sizeClass}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-40 mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => (
            <button
              key={opt.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                opt.onSelect();
              }}
              className="w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              {opt.format === 'pdf' ? (
                <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <FileCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {opt.label}
                </p>
                {opt.hint && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{opt.hint}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
