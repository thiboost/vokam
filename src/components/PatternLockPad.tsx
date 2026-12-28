import React, { useCallback, useRef, useState } from 'react';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import { MIN_PATTERN_DOTS } from '../lib/securityPatternService';

interface PatternLockPadProps {
  mode: 'setup' | 'verify';
  title?: string;
  subtitle?: string;
  error?: string | null;
  disabled?: boolean;
  onComplete: (pattern: number[]) => void;
  submitLabel?: string;
}

const GRID_COORDS = [
  { index: 0, x: 50, y: 50 },
  { index: 1, x: 140, y: 50 },
  { index: 2, x: 230, y: 50 },
  { index: 3, x: 50, y: 140 },
  { index: 4, x: 140, y: 140 },
  { index: 5, x: 230, y: 140 },
  { index: 6, x: 50, y: 230 },
  { index: 7, x: 140, y: 230 },
  { index: 8, x: 230, y: 230 },
];

const HIT_RADIUS = 30;

export const PatternLockPad: React.FC<PatternLockPadProps> = ({
  mode,
  title,
  subtitle,
  error,
  disabled = false,
  onComplete,
  submitLabel,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const getSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scaleX = 280 / rect.width;
    const scaleY = 280 / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }, []);

  const hitTest = useCallback((x: number, y: number): number | null => {
    for (const pt of GRID_COORDS) {
      const dx = x - pt.x;
      const dy = y - pt.y;
      if (dx * dx + dy * dy <= HIT_RADIUS * HIT_RADIUS) {
        return pt.index;
      }
    }
    return null;
  }, []);

  const addDot = useCallback((idx: number) => {
    setSelected((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    setLocalError(null);
    setDrawing(true);
    setCursor(pt);
    const hit = hitTest(pt.x, pt.y);
    if (hit !== null) {
      setSelected([hit]);
    } else {
      setSelected([]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawing || disabled) return;
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    setCursor(pt);
    const hit = hitTest(pt.x, pt.y);
    if (hit !== null) {
      addDot(hit);
    }
  };

  const finishDrawing = useCallback(
    (finalList: number[]) => {
      setDrawing(false);
      setCursor(null);
      if (finalList.length === 0) return;
      if (finalList.length < MIN_PATTERN_DOTS) {
        setLocalError(`Reliez au moins ${MIN_PATTERN_DOTS} points distincts.`);
        return;
      }
      setLocalError(null);
      if (mode === 'verify') {
        onComplete(finalList);
        setSelected([]);
      }
    },
    [mode, onComplete]
  );

  const handlePointerUp = () => {
    if (!drawing) return;
    finishDrawing(selected);
  };

  const handleReset = () => {
    setSelected([]);
    setCursor(null);
    setLocalError(null);
  };

  const handleConfirmSetup = () => {
    if (selected.length < MIN_PATTERN_DOTS) {
      setLocalError(`Reliez au moins ${MIN_PATTERN_DOTS} points distincts.`);
      return;
    }
    setLocalError(null);
    onComplete(selected);
    setSelected([]);
  };

  const displayError = error || localError;
  const linePoints = selected
    .map((idx) => GRID_COORDS[idx])
    .map((pt) => `${pt.x},${pt.y}`)
    .join(' ');
  const lastDot = selected.length > 0 ? GRID_COORDS[selected[selected.length - 1]] : null;

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-[300px] mx-auto select-none">
      {title && (
        <div className="text-center space-y-1">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{subtitle}</p>
          )}
        </div>
      )}

      <div
        className={`relative w-full max-w-[260px] aspect-square rounded-2xl border p-2 transition-colors ${
          displayError
            ? 'border-rose-400 bg-rose-50/40 dark:border-rose-500/70 dark:bg-rose-950/20'
            : 'border-slate-200 bg-slate-50/90 dark:border-slate-700 dark:bg-slate-900/90'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 280 280"
          className="w-full h-full touch-none cursor-crosshair"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label="Grille de schéma de déverrouillage 3 par 3"
        >
          {selected.length > 1 && (
            <polyline
              points={linePoints}
              fill="none"
              stroke={displayError ? '#e11d48' : '#2563eb'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.85}
            />
          )}

          {drawing && lastDot && cursor && (
            <line
              x1={lastDot.x}
              y1={lastDot.y}
              x2={cursor.x}
              y2={cursor.y}
              stroke="#3b82f6"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="6 6"
              opacity={0.6}
            />
          )}

          {GRID_COORDS.map((pt) => {
            const order = selected.indexOf(pt.index);
            const active = order !== -1;
            return (
              <g key={pt.index}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={active ? 22 : 17}
                  className={
                    active
                      ? displayError
                        ? 'fill-rose-100 dark:fill-rose-900/50 stroke-rose-500'
                        : 'fill-blue-100 dark:fill-blue-900/50 stroke-blue-600 dark:stroke-blue-400'
                      : 'fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600'
                  }
                  strokeWidth={active ? 3 : 2}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={active ? 7 : 5}
                  className={
                    active
                      ? displayError
                        ? 'fill-rose-600 dark:fill-rose-400'
                        : 'fill-blue-600 dark:fill-blue-400'
                      : 'fill-slate-400 dark:fill-slate-500'
                  }
                />
                {active && (
                  <text
                    x={pt.x + 16}
                    y={pt.y - 14}
                    textAnchor="middle"
                    className="fill-blue-700 dark:fill-blue-300 text-[10px] font-bold pointer-events-none"
                  >
                    {order + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {displayError && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center" role="alert">
          {displayError}
        </p>
      )}

      <div className="flex items-center justify-between w-full px-1 gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {selected.length} point{selected.length > 1 ? 's' : ''} relié{selected.length > 1 ? 's' : ''} (min. {MIN_PATTERN_DOTS})
        </span>
        <button
          type="button"
          onClick={handleReset}
          disabled={disabled || selected.length === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Effacer
        </button>
      </div>

      {mode === 'setup' && (
        <button
          type="button"
          onClick={handleConfirmSetup}
          disabled={disabled || selected.length < MIN_PATTERN_DOTS}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          {submitLabel || 'Valider ce schéma'}
        </button>
      )}
    </div>
  );
};
