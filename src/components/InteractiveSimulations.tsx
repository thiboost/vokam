import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Code2, Film, Lock, RotateCcw, Shield, Sparkles, Terminal } from 'lucide-react';
import type { SimulationType } from '../types';

export function QuadraticSimulation() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-4);
  const [c, setC] = useState(3);

  const safeA = Math.abs(a) < 0.1 ? 0.1 * (a < 0 ? -1 : 1) : a;
  const delta = b * b - 4 * safeA * c;
  const alpha = -b / (2 * safeA);
  const beta = safeA * alpha * alpha + b * alpha + c;

  const roots: number[] = [];
  if (delta > 0.001) {
    roots.push((-b - Math.sqrt(delta)) / (2 * safeA));
    roots.push((-b + Math.sqrt(delta)) / (2 * safeA));
  } else if (Math.abs(delta) <= 0.001) {
    roots.push(alpha);
  }

  // Coordinate frame: x in [-6, 8], y in [-8, 12]
  const width = 560;
  const height = 320;
  const xMin = -6;
  const xMax = 8;
  const yMin = -8;
  const yMax = 12;

  const toSvgX = (x: number) => ((x - xMin) / (xMax - xMin)) * width;
  const toSvgY = (y: number) => height - ((y - yMin) / (yMax - yMin)) * height;

  const points: string[] = [];
  for (let i = 0; i <= 140; i++) {
    const x = xMin + (i / 140) * (xMax - xMin);
    const y = safeA * x * x + b * x + c;
    const clampedY = Math.max(yMin - 4, Math.min(yMax + 4, y));
    points.push(`${toSvgX(x).toFixed(1)},${toSvgY(clampedY).toFixed(1)}`);
  }

  const originX = toSvgX(0);
  const originY = toSvgY(0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h4 className="text-sm font-semibold font-display text-slate-900">
              Courbe représentative de f(x)
            </h4>
            <p className="text-xs font-mono text-slate-600 tabular-nums mt-0.5">
              f(x) = {safeA.toFixed(1)}x² {b >= 0 ? '+' : '-'} {Math.abs(b).toFixed(1)}x {c >= 0 ? '+' : '-'} {Math.abs(c).toFixed(1)}
            </p>
          </div>
          <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
            {delta > 0.001 ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Δ &gt; 0 · Deux racines réelles</span>
              </>
            ) : Math.abs(delta) <= 0.001 ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-blue-700" />
                <span>Δ = 0 · Une racine double</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-amber-700" />
                <span>Δ &lt; 0 · Aucune racine réelle</span>
              </>
            )}
          </div>
        </div>

        <div className="w-full overflow-hidden rounded-lg bg-[#F7F8FA] border border-slate-200">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block"
            aria-label="Graphique interactif d'une parabole"
          >
            {/* Grid lines */}
            {Array.from({ length: xMax - xMin + 1 }, (_, i) => xMin + i).map((x) => (
              <line
                key={`gx-${x}`}
                x1={toSvgX(x)}
                y1={0}
                x2={toSvgX(x)}
                y2={height}
                stroke={x === 0 ? '#334155' : '#E2E8F0'}
                strokeWidth={x === 0 ? 1.5 : 1}
              />
            ))}
            {Array.from({ length: 11 }, (_, i) => yMin + i * 2).map((y) => (
              <line
                key={`gy-${y}`}
                x1={0}
                y1={toSvgY(y)}
                x2={width}
                y2={toSvgY(y)}
                stroke={y === 0 ? '#334155' : '#E2E8F0'}
                strokeWidth={y === 0 ? 1.5 : 1}
              />
            ))}

            {/* Axis labels */}
            <text x={width - 14} y={originY - 6} fontSize="11" fill="#475569" fontFamily="IBM Plex Mono">x</text>
            <text x={originX + 6} y={14} fontSize="11" fill="#475569" fontFamily="IBM Plex Mono">y</text>

            {/* Symmetry axis */}
            <line
              x1={toSvgX(alpha)}
              y1={0}
              x2={toSvgX(alpha)}
              y2={height}
              stroke="#94A3B8"
              strokeDasharray="4 4"
              strokeWidth="1"
            />

            {/* Parabola path */}
            <polyline
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={points.join(' ')}
            />

            {/* Roots */}
            {roots.map((r, idx) => (
              <g key={`root-${idx}`}>
                <circle
                  cx={toSvgX(r)}
                  cy={originY}
                  r="5.5"
                  fill="#047857"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={toSvgX(r)}
                  y={originY + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#065F46"
                  fontFamily="IBM Plex Mono"
                >
                  {r.toFixed(1)}
                </text>
              </g>
            ))}

            {/* Vertex */}
            {beta >= yMin && beta <= yMax && alpha >= xMin && alpha <= xMax && (
              <g>
                <circle
                  cx={toSvgX(alpha)}
                  cy={toSvgY(beta)}
                  r="5.5"
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={toSvgX(alpha)}
                  y={toSvgY(beta) + (safeA > 0 ? 18 : -10)}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#1E3A8A"
                  fontFamily="IBM Plex Mono"
                >
                  S({alpha.toFixed(1)} ; {beta.toFixed(1)})
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>

      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold font-display text-slate-900">Paramètres</h4>
            <button
              type="button"
              onClick={() => {
                setA(1);
                setB(-4);
                setC(3);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser
            </button>
          </div>

          <label className="block">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Coefficient a</span>
              <span className="font-mono tabular-nums text-slate-900">{safeA.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="-3"
              max="3"
              step="0.5"
              value={a}
              onChange={(e) => setA(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Coefficient b</span>
              <span className="font-mono tabular-nums text-slate-900">{b.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="-8"
              max="8"
              step="1"
              value={b}
              onChange={(e) => setB(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Constante c</span>
              <span className="font-mono tabular-nums text-slate-900">{c.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="-6"
              max="8"
              step="1"
              value={c}
              onChange={(e) => setC(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </label>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Discriminant (Δ)</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">{delta.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Sommet S(α ; β)</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              ({alpha.toFixed(2)} ; {beta.toFixed(2)})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Racines réelles</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {roots.length === 0 ? 'Aucune' : roots.map((r) => r.toFixed(2)).join(' ; ')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CircuitSimulation() {
  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(24);

  const current = voltage / resistance; // Amperes
  const power = voltage * current; // Watts
  const highLoad = current > 1.0 || power > 15;
  const animDuration = Math.max(0.45, Math.min(4.5, 1.4 / Math.max(0.15, current)));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h4 className="text-sm font-semibold font-display text-slate-900">
              Schéma électrique interactif (Loi d’Ohm)
            </h4>
            <p className="text-xs font-mono text-slate-600 mt-0.5">U = R × I · P = U × I</p>
          </div>
          <div className="text-xs font-medium flex items-center gap-1.5 text-slate-700">
            {highLoad ? (
              <>
                <AlertCircle className="w-4 h-4 text-amber-700" />
                <span>Charge élevée · Vérifier le calibre</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Régime nominal</span>
              </>
            )}
          </div>
        </div>

        <div className="w-full overflow-hidden rounded-lg bg-[#F7F8FA] border border-slate-200">
          <svg viewBox="0 0 560 280" className="w-full h-auto block" aria-label="Schéma de circuit électrique">
            {/* Wire loop */}
            <rect
              x="90"
              y="55"
              width="380"
              height="170"
              rx="14"
              fill="none"
              stroke="#334155"
              strokeWidth="3"
            />

            {/* Animated current dots */}
            {[0, 0.25, 0.5, 0.75].map((offset) => (
              <circle key={offset} r="5" fill={highLoad ? '#B45309' : '#1D4ED8'}>
                <animateMotion
                  dur={`${animDuration}s`}
                  repeatCount="indefinite"
                  begin={`${-offset * animDuration}s`}
                  path="M 90 69 L 470 69 L 470 211 L 90 211 Z"
                />
              </circle>
            ))}

            {/* Voltage Source on left */}
            <rect x="64" y="106" width="52" height="68" rx="8" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="2" />
            <text x="90" y="135" textAnchor="middle" fontSize="13" fontWeight="600" fill="#1E3A8A" fontFamily="IBM Plex Mono">
              U
            </text>
            <text x="90" y="155" textAnchor="middle" fontSize="11" fill="#334155" fontFamily="IBM Plex Mono">
              {voltage} V
            </text>

            {/* Resistor on top */}
            <rect x="215" y="34" width="130" height="42" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
            <text x="280" y="54" textAnchor="middle" fontSize="12" fontWeight="600" fill="#0F172A" fontFamily="IBM Plex Mono">
              R = {resistance} Ω
            </text>
            <text x="280" y="69" textAnchor="middle" fontSize="10" fill="#475569" fontFamily="DM Sans">
              Conducteur ohmique
            </text>

            {/* Ammeter on right */}
            <circle cx="470" cy="140" r="32" fill="#FFFFFF" stroke={highLoad ? '#B45309' : '#047857'} strokeWidth="2" />
            <text x="470" y="138" textAnchor="middle" fontSize="12" fontWeight="600" fill="#0F172A" fontFamily="IBM Plex Mono">
              A
            </text>
            <text x="470" y="154" textAnchor="middle" fontSize="10" fill="#334155" fontFamily="IBM Plex Mono">
              {current.toFixed(2)}A
            </text>

            {/* Bottom info */}
            <rect x="200" y="205" width="160" height="40" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="280" y="229" textAnchor="middle" fontSize="12" fill="#1E293B" fontFamily="IBM Plex Mono">
              P = {power.toFixed(2)} W
            </text>
          </svg>
        </div>
      </div>

      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold font-display text-slate-900">Contrôles</h4>
            <button
              type="button"
              onClick={() => {
                setVoltage(12);
                setResistance(24);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser
            </button>
          </div>

          <label className="block">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Tension U (Volts)</span>
              <span className="font-mono tabular-nums text-slate-900">{voltage} V</span>
            </div>
            <input
              type="range"
              min="3"
              max="24"
              step="1"
              value={voltage}
              onChange={(e) => setVoltage(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Résistance R (Ohms)</span>
              <span className="font-mono tabular-nums text-slate-900">{resistance} Ω</span>
            </div>
            <input
              type="range"
              min="6"
              max="100"
              step="2"
              value={resistance}
              onChange={(e) => setResistance(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </label>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Intensité (I = U / R)</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">{current.toFixed(2)} A</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Puissance (P = U × I)</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">{power.toFixed(2)} W</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Résistance équivalente</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">{resistance} Ω</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const SYNTHESIS_STEPS = [
  {
    id: 'corpus',
    title: '01. Analyse du corpus',
    prompt: 'Relevez la thèse centrale de chaque document et identifiez deux points de tension ou de convergence.',
    tip: 'Notez toujours le nom de l’auteur, la date et le genre du document dans vos notes préparatoires.',
  },
  {
    id: 'prob',
    title: '02. Formulation de la problématique',
    prompt: 'Transformez votre constat en une question ouverte qui ne se répond ni par oui ni par non.',
    tip: 'Privilégiez des formulations comme « Dans quelle mesure… » ou « Comment expliquer que… ».',
  },
  {
    id: 'plan',
    title: '03. Construction du plan',
    prompt: 'Organisez 2 ou 3 axes thématiques où chaque paragraphe confronte au moins deux documents.',
    tip: 'Évitez de consacrer une partie entière à un seul texte.',
  },
  {
    id: 'trans',
    title: '04. Transitions et bilan',
    prompt: 'Rédigez une phrase de bilan à la fin de chaque partie avant d’annoncer la suivante.',
    tip: 'La conclusion répond directement à la problématique sans ajouter de nouvel argument.',
  },
];

export function StepsSimulation() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const current = SYNTHESIS_STEPS[activeIndex];
  const completedCount = SYNTHESIS_STEPS.filter((s) => (notes[s.id] || '').trim().length > 10).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-2">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-semibold font-display text-slate-900">Atelier de plan</h4>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {completedCount}/{SYNTHESIS_STEPS.length} étapes
          </span>
        </div>
        {SYNTHESIS_STEPS.map((step, idx) => {
          const isDone = (notes[step.id] || '').trim().length > 10;
          const active = idx === activeIndex;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors ${
                active
                  ? 'border-blue-700 bg-blue-50/60 text-slate-900'
                  : 'border-transparent hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{step.title}</span>
                {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
              </div>
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
        <div>
          <h4 className="text-base font-semibold font-display text-slate-900">{current.title}</h4>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">{current.prompt}</p>
          <p className="text-xs text-slate-500 mt-2">Conseil méthodologique : {current.tip}</p>

          <textarea
            value={notes[current.id] || ''}
            onChange={(e) => setNotes((prev) => ({ ...prev, [current.id]: e.target.value }))}
            placeholder="Rédigez votre brouillon pour cette étape…"
            rows={5}
            className="w-full mt-4 rounded-lg border border-slate-200 bg-[#F7F8FA] p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white transition-colors"
          />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Étape précédente
          </button>
          <button
            type="button"
            disabled={activeIndex === SYNTHESIS_STEPS.length - 1}
            onClick={() => setActiveIndex((i) => Math.min(SYNTHESIS_STEPS.length - 1, i + 1))}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Étape suivante
          </button>
        </div>
      </div>
    </div>
  );
}

export function CyberSecuritySimulation() {
  const [candidate, setCandidate] = useState('Vokam#Cyber2026!');

  const length = candidate.length;
  const hasLower = /[a-z]/.test(candidate);
  const hasUpper = /[A-Z]/.test(candidate);
  const hasDigit = /[0-9]/.test(candidate);
  const hasSymbol = /[^a-zA-Z0-9]/.test(candidate);

  const charset =
    (hasLower ? 26 : 0) +
    (hasUpper ? 26 : 0) +
    (hasDigit ? 10 : 0) +
    (hasSymbol ? 32 : 0);

  const entropyBits = length > 0 && charset > 0 ? Math.round(length * Math.log2(charset)) : 0;
  const score =
    entropyBits >= 80
      ? { label: 'Très fort', color: 'text-emerald-700 dark:text-emerald-400', bar: 'bg-emerald-600', pct: 100, crack: 'Plusieurs millions d’années' }
      : entropyBits >= 60
        ? { label: 'Solide', color: 'text-blue-700 dark:text-blue-400', bar: 'bg-blue-600', pct: 75, crack: 'Des siècles' }
        : entropyBits >= 40
          ? { label: 'Moyen', color: 'text-amber-700 dark:text-amber-400', bar: 'bg-amber-500', pct: 48, crack: 'Quelques jours à mois' }
          : { label: 'Vulnérable', color: 'text-rose-700 dark:text-rose-400', bar: 'bg-rose-600', pct: 22, crack: 'Quelques secondes à heures' };

  const checks = [
    { ok: length >= 12, label: 'Longueur ≥ 12 caractères (recommandé : 14+)' },
    { ok: hasLower && hasUpper, label: 'Mélange minuscules et majuscules' },
    { ok: hasDigit, label: 'Présence de chiffres' },
    { ok: hasSymbol, label: 'Caractères spéciaux (!@#$%...)' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold font-display text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Atelier Cybersécurité : Entropie & résistance au brute force
            </h4>
            <span className={`text-xs font-semibold ${score.color}`}>{score.label}</span>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Testez une phrase secrète fictive (analyse 100 % locale, rien n’est envoyé) :
            </span>
            <input
              type="text"
              value={candidate}
              onChange={(e) => setCandidate(e.target.value)}
              placeholder="Saisissez un mot de passe de test…"
              className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </label>

          <div className="mt-4">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-600 dark:text-slate-400">Entropie estimée</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{entropyBits} bits</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${score.bar}`}
                style={{ width: `${score.pct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              Temps estimé face à une attaque brute force rapide :{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">{score.crack}</span>
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
          <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
          <span>Bon réflexe défense : associez un mot de passe unique à la double authentification (MFA) et au hachage salé PBKDF2/Argon2.</span>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <h4 className="text-sm font-semibold font-display text-slate-900 dark:text-slate-100">
            Critères de durcissement
          </h4>
          {checks.map((item) => (
            <div
              key={item.label}
              className="flex items-start gap-2.5 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
            >
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <span className={item.ok ? 'text-slate-800 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}>
                {item.label}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCandidate('Cyber!Fort#2026_Defense')}
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Tester un exemple robuste
        </button>
      </div>
    </div>
  );
}

const PENTEST_PHASES = [
  {
    id: 'scope',
    title: '01. Autorisation & périmètre',
    command: 'scope: app-sandbox.vokam.local (autorisation écrite signée)',
    note: 'Vérifiez toujours les cibles incluses/exclues, les horaires de test et le contact d’urgence.',
    remediation: 'Sans mandat écrit, tout test actif est illégal.',
  },
  {
    id: 'recon',
    title: '02. Reconnaissance & surface',
    command: 'curl -I https://app-sandbox.vokam.local',
    note: 'Analysez les en-têtes HTTP de sécurité (CSP, HSTS, X-Frame-Options) et cartographiez les routes.',
    remediation: 'Masquer les versions serveur et activer Content-Security-Policy.',
  },
  {
    id: 'owasp',
    title: '03. Audit OWASP contrôlé',
    command: 'check: contrôle d’accès (IDOR), validation entrées, CSRF',
    note: 'Vérifiez qu’un utilisateur ne peut jamais lire ni modifier la ressource d’un autre compte.',
    remediation: 'Appliquer des contrôles d’autorisation stricts côté serveur.',
  },
  {
    id: 'report',
    title: '04. Rapport & remédiation',
    command: 'report: sévérité CVSS + correctif + contre-test',
    note: 'Documentez la preuve de concept minimale, l’impact métier et la marche à suivre pour corriger.',
    remediation: 'Re-tester chaque faille corrigée avant la clôture de l’audit.',
  },
];

export function PentestingSimulation() {
  const [checked, setChecked] = useState<string[]>(['scope']);
  const [activePhase, setActivePhase] = useState(0);
  const phase = PENTEST_PHASES[activePhase];

  const toggleChecked = (id: string) => {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
        <div className="flex items-center justify-between mb-1">
          <h4 className="text-sm font-semibold font-display text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Méthodologie Pentesting
          </h4>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {checked.length}/{PENTEST_PHASES.length} validées
          </span>
        </div>
        {PENTEST_PHASES.map((item, idx) => {
          const isActive = idx === activePhase;
          const isDone = checked.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePhase(idx)}
              className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors ${
                isActive
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{item.title}</span>
                {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
              </div>
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-7 bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
            <span>lab-ethique@vokam:~$</span>
            <span>{phase.title}</span>
          </div>
          <div className="rounded-lg bg-slate-900 border border-slate-800 px-3.5 py-3 font-mono text-xs text-emerald-400">
            $ {phase.command}
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">{phase.note}</p>
          <p className="text-xs text-amber-300">
            Mesure corrective : {phase.remediation}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={() => toggleChecked(phase.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              checked.includes(phase.id)
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {checked.includes(phase.id) ? 'Étape validée' : 'Marquer cette étape comme maîtrisée'}
          </button>
          <button
            type="button"
            onClick={() => setActivePhase((i) => (i + 1) % PENTEST_PHASES.length)}
            className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-xs font-semibold"
          >
            Phase suivante
          </button>
        </div>
      </div>
    </div>
  );
}

export function CodingSimulation() {
  const [selected, setSelected] = useState<'unsafe' | 'safe'>('unsafe');
  const [testInput, setTestInput] = useState("' OR '1'='1");

  const safeResult =
    selected === 'safe'
      ? `Requête paramétrée : SELECT id, name FROM users WHERE name = ?\nParamètre lié : ["${testInput}"] -> Traité comme simple texte (injection neutralisée).`
      : `Concaténation dangereuse : SELECT id, name FROM users WHERE name = '${testInput}'\nRisque : la logique SQL peut être détournée par l’entrée utilisateur !`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold font-display text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <Code2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Atelier Codage Sécurisé
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Comparez l’exécution d’une requête SQL concaténée et d’une requête paramétrée face à une entrée suspecte.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSelected('unsafe')}
              className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                selected === 'unsafe'
                  ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              Code vulnérable
            </button>
            <button
              type="button"
              onClick={() => setSelected('safe')}
              className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                selected === 'safe'
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              Code sécurisé
            </button>
          </div>

          <label className="block pt-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Entrée simulée</span>
            <input
              type="text"
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>
      </div>

      <div className="lg:col-span-7 bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400">
          <span>analyse-statique.ts</span>
          <span className={selected === 'safe' ? 'text-emerald-400' : 'text-rose-400'}>
            {selected === 'safe' ? 'SÉCURISÉ' : 'ALERTE INJECTION'}
          </span>
        </div>
        <pre className="rounded-lg bg-slate-900 border border-slate-800 p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed text-slate-200">
          {safeResult}
        </pre>
        <p className="text-xs text-slate-400">
          Astuce dev : validez aussi la longueur et le type côté serveur avant tout accès à la base de données.
        </p>
      </div>
    </div>
  );
}

export function AiPromptLabSimulation() {
  const [role, setRole] = useState('Formateur expert en pédagogie');
  const [task, setTask] = useState('Expliquer le principe du RAG avec une analogie simple');
  const [format, setFormat] = useState<'bullets' | 'table' | 'quiz'>('bullets');
  const [temperature, setTemperature] = useState(0.4);

  const formatLabel =
    format === 'bullets'
      ? '3 points clairs avec exemple concret'
      : format === 'table'
        ? 'Tableau comparatif (Avantage / Limite)'
        : 'Quiz rapide de 3 questions avec corrigé';

  const qualityScore =
    (role.trim().length >= 10 ? 35 : 15) +
    (task.trim().length >= 15 ? 40 : 20) +
    (temperature <= 0.7 ? 25 : 15);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold font-display text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            Atelier IA : Constructeur de prompt structuré
          </h4>
          <span className="text-xs font-mono font-semibold text-violet-700 dark:text-violet-300">
            Clarté {qualityScore}%
          </span>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Rôle attribué à l&apos;IA</span>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Tâche précise</span>
          <textarea
            rows={2}
            value={task}
            onChange={(e) => setTask(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
        </label>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'bullets' as const, label: 'Liste claire' },
            { id: 'table' as const, label: 'Tableau' },
            { id: 'quiz' as const, label: 'Quiz corrigé' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormat(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                format === opt.id
                  ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="block">
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-slate-600 dark:text-slate-400">Température (précision ↔ créativité)</span>
            <span className="font-mono text-slate-900 dark:text-slate-100">{temperature.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={temperature}
            onChange={(e) => setTemperature(Number(e.target.value))}
            className="w-full accent-violet-600"
          />
        </label>
      </div>

      <div className="lg:col-span-6 bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400">
          <span>prompt-structure.txt</span>
          <span>temp={temperature.toFixed(1)}</span>
        </div>
        <pre className="rounded-lg bg-slate-900 border border-slate-800 p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed text-slate-200 flex-1">
{`[RÔLE]\nAgis comme : ${role || '…'}\n\n[MISSION]\n${task || '…'}\n\n[FORMAT ATTENDU]\n${formatLabel}\n\n[GARDE-FOU]\nSi une information est incertaine, signale-le clairement sans inventer.`}
        </pre>
        <p className="text-xs text-slate-400">
          {temperature <= 0.3
            ? 'Réglage factuel : idéal pour le code, l’audit et les synthèses précises.'
            : temperature <= 0.7
              ? 'Réglage équilibré : parfait pour la pédagogie et la rédaction claire.'
              : 'Réglage créatif : utile pour le brainstorming, à relire attentivement.'}
        </p>
      </div>
    </div>
  );
}

export function VideoEditingSimulation() {
  const [cutType, setCutType] = useState<'hard' | 'jcut' | 'lcut'>('jcut');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [voiceDb, setVoiceDb] = useState(-6);
  const [musicDb, setMusicDb] = useState(-22);

  const audioBalanceOk = voiceDb - musicDb >= 12;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7 bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold font-display text-white inline-flex items-center gap-2">
            <Film className="w-4 h-4 text-sky-400" />
            Atelier Montage : Timeline &amp; mixage audio
          </h4>
          <span className="text-xs font-mono text-sky-300">{fps} fps · MP4 H.264</span>
        </div>

        {/* Visual tracks */}
        <div className="space-y-2.5 bg-slate-900 rounded-xl p-4 border border-slate-800 font-mono text-[11px]">
          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">V1</span>
            <div className="flex-1 flex gap-1 h-8">
              <div className="w-1/2 rounded-md bg-sky-600/80 border border-sky-400/50 flex items-center justify-center">
                Plan A (Intro)
              </div>
              <div className="w-1/2 rounded-md bg-indigo-600/80 border border-indigo-400/50 flex items-center justify-center">
                Plan B (Démo)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">A1</span>
            <div className="flex-1 flex gap-1 h-7">
              <div
                className={`rounded-md bg-emerald-600/80 border border-emerald-400/50 flex items-center justify-center transition-all ${
                  cutType === 'jcut' ? 'w-[38%]' : cutType === 'lcut' ? 'w-[62%]' : 'w-1/2'
                }`}
              >
                Voix A
              </div>
              <div
                className={`rounded-md bg-teal-600/80 border border-teal-400/50 flex items-center justify-center transition-all ${
                  cutType === 'jcut' ? 'w-[62%]' : cutType === 'lcut' ? 'w-[38%]' : 'w-1/2'
                }`}
              >
                Voix B
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">A2</span>
            <div className="flex-1 h-5 rounded-md bg-amber-600/50 border border-amber-400/40 flex items-center px-2 text-amber-100">
              Musique de fond ({musicDb} dB)
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          {cutType === 'jcut'
            ? 'J-cut : la voix du Plan B démarre avant l’image pour une transition fluide et naturelle.'
            : cutType === 'lcut'
              ? 'L-cut : l’audio du Plan A continue brièvement sur le Plan B pour accompagner la réaction.'
              : 'Coupe franche (Hard cut) : changement simultané image + son pour un rythme nerveux.'}
        </p>
      </div>

      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
              Type de transition
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['hard', 'jcut', 'lcut'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCutType(t)}
                  className={`py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    cutType === t
                      ? 'border-sky-600 bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t === 'hard' ? 'Hard cut' : t === 'jcut' ? 'J-cut' : 'L-cut'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
              Cadence d&apos;image
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {([24, 30, 60] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFps(val)}
                  className={`py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                    fps === val
                      ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {val} fps
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 dark:text-slate-400">Niveau voix</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">{voiceDb} dB</span>
            </div>
            <input
              type="range"
              min="-18"
              max="0"
              value={voiceDb}
              onChange={(e) => setVoiceDb(Number(e.target.value))}
              className="w-full accent-emerald-600"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 dark:text-slate-400">Niveau musique</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">{musicDb} dB</span>
            </div>
            <input
              type="range"
              min="-36"
              max="-6"
              value={musicDb}
              onChange={(e) => setMusicDb(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
          </label>
        </div>

        <div
          className={`rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2 ${
            audioBalanceOk
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
          }`}
        >
          {audioBalanceOk ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>
            {audioBalanceOk
              ? 'Mixage équilibré : la voix reste parfaitement intelligible.'
              : 'Attention : baissez la musique pour détacher la voix (écart min. 12 dB).'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CourseSimulation({ type }: { type: SimulationType }) {
  if (type === 'ai') return <AiPromptLabSimulation />;
  if (type === 'editing') return <VideoEditingSimulation />;
  if (type === 'cyber') return <CyberSecuritySimulation />;
  if (type === 'pentesting') return <PentestingSimulation />;
  if (type === 'coding') return <CodingSimulation />;
  if (type === 'quadratic') return <QuadraticSimulation />;
  if (type === 'circuit') return <CircuitSimulation />;
  return <StepsSimulation />;
}
