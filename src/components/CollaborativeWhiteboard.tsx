import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2 } from 'lucide-react';
import type { BoardPoint, BoardStroke } from '../types';

interface CollaborativeWhiteboardProps {
  strokes: BoardStroke[];
  clientId: string;
  onAddStroke: (stroke: BoardStroke) => void;
  onUndo: () => void;
  onClear: () => void;
}

const COLORS = [
  { hex: '#111827', label: 'Noir' },
  { hex: '#1D4ED8', label: 'Bleu' },
  { hex: '#047857', label: 'Vert' },
  { hex: '#B91C1C', label: 'Rouge' },
];

export function CollaborativeWhiteboard({
  strokes,
  clientId,
  onAddStroke,
  onUndo,
  onClear,
}: CollaborativeWhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const currentPointsRef = useRef<BoardPoint[]>([]);
  const [color, setColor] = useState('#1D4ED8');
  const [lineWidth, setLineWidth] = useState(3);

  const redraw = (livePoints?: BoardPoint[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dot grid
    ctx.fillStyle = '#CBD5E1';
    for (let x = 24; x < w; x += 28) {
      for (let y = 24; y < h; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    const drawStroke = (pts: BoardPoint[], strokeColor: string, strokeWidth: number) => {
      if (pts.length === 0) return;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x * w, pts[0].y * h);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * w, pts[i].y * h);
      }
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x * w + 0.1, pts[0].y * h + 0.1);
      }
      ctx.stroke();
    };

    for (const stroke of strokes) {
      drawStroke(stroke.points, stroke.color, stroke.width);
    }
    if (livePoints && livePoints.length > 0) {
      drawStroke(livePoints, color, lineWidth);
    }
  };

  useEffect(() => {
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes, color, lineWidth]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): BoardPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormalizedPoint(e);
    currentPointsRef.current = [pt];
    redraw(currentPointsRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getNormalizedPoint(e);
    if (currentPointsRef.current.length < 480) {
      currentPointsRef.current.push(pt);
    }
    redraw(currentPointsRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = currentPointsRef.current;
    currentPointsRef.current = [];
    if (pts.length > 0) {
      onAddStroke({
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        color,
        width: lineWidth,
        points: pts,
        authorId: clientId,
      });
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2" role="group" aria-label="Couleur du stylo">
            {COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                aria-label={`Couleur ${c.label}`}
                onClick={() => setColor(c.hex)}
                className={`w-7 h-7 rounded-full border-2 transition-transform ${
                  color === c.hex ? 'border-slate-900 scale-110' : 'border-white shadow-sm'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 ml-1">
            <span>Épaisseur</span>
            <input
              type="range"
              min="2"
              max="10"
              value={lineWidth}
              onChange={(e) => setLineWidth(Number(e.target.value))}
              className="w-20 accent-blue-700"
            />
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={strokes.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Annuler
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={strokes.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Eraser className="w-3.5 h-3.5" />
            Effacer
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={960}
        height={500}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-[420px] touch-none cursor-crosshair bg-white block"
      />
    </div>
  );
}
