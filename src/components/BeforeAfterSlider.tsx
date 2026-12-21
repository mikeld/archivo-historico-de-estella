import React, { useState, useRef, useCallback } from "react";
import { MapPin } from "lucide-react";

export interface ComparisonPair {
  id: string;
  title: string;
  location: string;
  beforeYear: string;
  beforeImage: string;
  beforeNote: string;
  afterYear: string;
  afterImage: string;
  afterNote: string;
  historyText: string;
}

export interface BeforeAfterSliderProps {
  pair: ComparisonPair;
  key?: React.Key;
}

export function BeforeAfterSlider({ pair }: BeforeAfterSliderProps) {
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPos(Math.round((x / rect.width) * 1000) / 10);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDragging(true);
    handleMove(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    handleMove(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  return (
    <div className="bg-white rounded-3xl border border-[#e5e3dc] shadow-sm overflow-hidden flex flex-col">
      {/* Slider Viewport — both images stay full-bleed, top image clipped via clipPath */}
      <div
        ref={containerRef}
        className="relative w-full aspect-[4/3] sm:aspect-[16/10] overflow-hidden select-none cursor-ew-resize bg-[#e8e5dc] touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* After Image (Full background) */}
        <img
          src={pair.afterImage}
          alt={`${pair.title} — ${pair.afterYear}`}
          className="absolute inset-0 w-full h-full object-cover"
          draggable={false}
          decoding="async"
        />

        {/* Before Image (Full foreground, clipped cleanly with clip-path) */}
        <img
          src={pair.beforeImage}
          alt={`${pair.title} — ${pair.beforeYear}`}
          className="absolute inset-0 w-full h-full object-cover"
          style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
          draggable={false}
          decoding="async"
        />

        {/* Labels */}
        <div className="absolute top-3.5 left-3.5 bg-[#2a2a1d]/85 backdrop-blur-sm text-amber-100 text-[11px] font-bold px-3 py-1 rounded-full shadow-md pointer-events-none">
          {pair.beforeYear}
        </div>
        <div className="absolute top-3.5 right-3.5 bg-black/70 backdrop-blur-sm text-white text-[11px] font-bold px-3 py-1 rounded-full shadow-md pointer-events-none">
          {pair.afterYear}
        </div>

        {/* Divider Line & Handle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.45)] pointer-events-none"
          style={{ left: `${sliderPos}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white shadow-xl flex items-center justify-center border-2 border-[#3f3f2c]">
            <svg className="w-4 h-4 fill-current text-[#3f3f2c]" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.59 16.59L10 18l6-6-6-6-1.41 1.41L13.17 12l-4.58 4.59z M15.41 16.59L14 18l-6-6 6-6 1.41 1.41L10.83 12l4.58 4.59z" />
            </svg>
          </div>
        </div>

        {/* Keyboard-accessible range control */}
        <input
          type="range"
          min={0}
          max={100}
          value={sliderPos}
          onChange={(e) => setSliderPos(Number(e.target.value))}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={`Comparador temporal: ${pair.title}`}
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:bottom-4 focus-visible:left-1/2 focus-visible:-translate-x-1/2 focus-visible:z-50"
        />

        {/* Subtle helper pill */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/55 backdrop-blur-sm text-white/95 text-[10px] uppercase tracking-wider px-3 py-1 rounded-full pointer-events-none">
          Arrastra para comparar
        </div>
      </div>

      {/* Info Card */}
      <div className="p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
            <MapPin className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>{pair.location}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
            <span>{pair.beforeYear}</span>
            <span aria-hidden="true">⟷</span>
            <span>{pair.afterYear}</span>
          </div>
        </div>

        <h3 className="font-serif font-bold text-xl sm:text-2xl text-[#2a2a1d] leading-snug">
          {pair.title}
        </h3>

        <p className="text-sm text-gray-600 leading-relaxed">
          {pair.historyText}
        </p>

        <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-600">
          <div>
            <strong className="text-gray-900 block text-[11px] mb-0.5">{pair.beforeYear}:</strong>
            <span>{pair.beforeNote}</span>
          </div>
          <div>
            <strong className="text-gray-900 block text-[11px] mb-0.5">{pair.afterYear}:</strong>
            <span>{pair.afterNote}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
