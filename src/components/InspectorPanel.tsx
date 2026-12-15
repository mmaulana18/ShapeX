import React, { useMemo, useState } from 'react';
import { Box, Grid, Image as ImageIcon, RotateCcw, Shuffle, Sliders, X } from 'lucide-react';
import type {
  BreedingParams,
  CanvasElement,
  ElementStyle,
  Extrude3DConfig,
  Extrude3DStyle,
  FillType,
  GridMapConfig,
  OverlapMode,
  ShapeModifiers,
  UploadedAsset,
} from '../types/studio';
import {
  BREED_MODES,
  CLASSIC_BREED_MODES,
  DEFAULT_SHAPE_MODIFIERS,
  FRACTION_PRESETS,
  MATH_BREED_MODES,
  OVERLAP_MODES,
} from '../lib/geometryEngine';
import {
  DEFAULT_MULTI_PALETTE,
  isAlgorithmicMode,
  STUDIO_PALETTES,
} from '../lib/mathCompositionEngine';
import {
  buildGridOverlayPath,
  DEFAULT_EXTRUDE_3D,
  DEFAULT_TRANSFORM_EFFECT,
  GRID_MAP_CATALOG,
} from '../lib/gridAnd3DEngine';

interface InspectorPanelProps {
  breeding: BreedingParams;
  gridMap: GridMapConfig;
  selectedElement: CanvasElement | null;
  defaultStyle: ElementStyle;
  uploadedAssets: UploadedAsset[];
  compact: boolean;
  onChangeBreeding: (patch: Partial<BreedingParams>) => void;
  onChangeGridMap: (patch: Partial<GridMapConfig>) => void;
  onChangeShapeModifiers: (patch: Partial<ShapeModifiers>) => void;
  onChangeStyle: (patch: Partial<ElementStyle>) => void;
  onUpdateSelectedElement: (patch: Partial<CanvasElement>, commit?: boolean) => void;
  onOpenTransformEffect: () => void;
}

type InspectorTab = 'breed' | 'shape' | 'style';

const QUICK_PALETTE = [
  '#2563EB',
  '#0F172A',
  '#059669',
  '#D97706',
  '#DC2626',
  '#0D9488',
  '#4F46E5',
  '#FFFFFF',
];

const SYMMETRY_OPTIONS = [0, 3, 4, 5, 6, 8];

const ASPECT_PRESETS: { label: string; x: number; y: number }[] = [
  { label: '1:1', x: 1, y: 1 },
  { label: 'Oval 3:2', x: 1.45, y: 0.92 },
  { label: 'Tall 2:3', x: 0.92, y: 1.45 },
  { label: 'Wide 2:1', x: 1.65, y: 0.78 },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  breeding,
  gridMap,
  selectedElement,
  defaultStyle,
  uploadedAssets,
  compact,
  onChangeBreeding,
  onChangeGridMap,
  onChangeShapeModifiers,
  onChangeStyle,
  onUpdateSelectedElement,
  onOpenTransformEffect,
}) => {
  const [tab, setTab] = useState<InspectorTab>('breed');
  const activeStyle = selectedElement ? selectedElement.style : defaultStyle;
  const mods: ShapeModifiers = {
    ...DEFAULT_SHAPE_MODIFIERS,
    ...(selectedElement?.shape.modifiers ?? {}),
  };
  const extrude: Extrude3DConfig = selectedElement?.extrude3D ?? DEFAULT_EXTRUDE_3D;
  const overlapMode: OverlapMode = selectedElement?.overlapMode ?? 'normal';
  const pad = compact ? 'p-3' : 'p-4';

  const gridMiniPaths = useMemo(() => {
    const map: Record<string, string> = {};
    for (const g of GRID_MAP_CATALOG) {
      map[g.id] = buildGridOverlayPath(
        { enabled: true, type: g.id, subdivisions: 6, strength: 100, showOverlay: true },
        40
      );
    }
    return map;
  }, []);

  const updateExtrude = (patch: Partial<Extrude3DConfig>) => {
    if (!selectedElement) return;
    onUpdateSelectedElement({ extrude3D: { ...extrude, ...patch } }, true);
  };

  return (
    <aside className="flex flex-col h-full w-full bg-white dark:bg-[#13161B] border-neutral-200 dark:border-[#252A33] select-none overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className={`${pad} pb-3 border-b border-neutral-200 dark:border-[#252A33] shrink-0`}>
        <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#1A1E25] rounded-lg">
          {(
            [
              { id: 'breed', label: 'Breed & Grid' },
              { id: 'shape', label: 'Shape & 3D' },
              { id: 'style', label: 'Style' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                tab === t.id
                  ? 'bg-white dark:bg-[#252A33] text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto">
        {tab === 'breed' && (
          <>
            {/* Auto-Applying Breeding & Mathematical Engine Controls */}
            <section className={`${pad} border-b border-neutral-200 dark:border-[#252A33] space-y-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Classic Fusion
                </h2>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Live auto-apply
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {CLASSIC_BREED_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    title={m.desc}
                    onClick={() => onChangeBreeding({ mode: m.id })}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      breeding.mode === m.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Algorithmic & Mathematical Composition Engines */}
              <div className="pt-2 border-t border-neutral-200/80 dark:border-[#252A33] space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Algorithmic & Math Engines
                  </h2>
                  <button
                    type="button"
                    title="Mutate math structure, variant, and complexity"
                    onClick={() =>
                      onChangeBreeding({
                        mathVariant: ((breeding.mathVariant || 0) + 1) % 6,
                        mathOrder: 3 + Math.floor(Math.random() * 8),
                        mathSeed: Math.floor(Math.random() * 999999) + 1,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
                  >
                    <Shuffle className="w-3 h-3" />
                    Mutate
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {MATH_BREED_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      title={`${m.desc}${m.formula ? ` (${m.formula})` : ''}`}
                      onClick={() => onChangeBreeding({ mode: m.id })}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate ${
                        breeding.mode === m.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {(() => {
                  const activeMeta = BREED_MODES.find((m) => m.id === breeding.mode);
                  if (!activeMeta) return null;
                  return (
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        {activeMeta.label}
                      </span>
                      {activeMeta.formula ? ` · ${activeMeta.formula}` : ''} — {activeMeta.desc}
                    </p>
                  );
                })()}
              </div>

              <div className="space-y-3 pt-1">
                {isAlgorithmicMode(breeding.mode) && (
                  <>
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">
                          Math Order / Complexity
                        </span>
                        <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                          {breeding.mathOrder || 6}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={12}
                        value={breeding.mathOrder || 6}
                        onChange={(e) => onChangeBreeding({ mathOrder: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-neutral-600 dark:text-neutral-400">
                          Algorithm Pattern
                        </span>
                        <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                          #{(breeding.mathVariant || 0) + 1}
                        </span>
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {[0, 1, 2, 3, 4, 5].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => onChangeBreeding({ mathVariant: v })}
                            className={`py-1 text-xs font-mono-num rounded border transition-colors ${
                              (breeding.mathVariant || 0) === v
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                            }`}
                          >
                            {v + 1}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-neutral-600 dark:text-neutral-400">Blend Ratio</span>
                    <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                      {breeding.ratio}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={breeding.ratio}
                    onChange={(e) => onChangeBreeding({ ratio: Number(e.target.value) })}
                    className="w-full studio-slider"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      {isAlgorithmicMode(breeding.mode) ? 'Phase / Twist' : 'Parent B Rotation'}
                    </span>
                    <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                      {breeding.rotationB}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={breeding.rotationB}
                    onChange={(e) => onChangeBreeding({ rotationB: Number(e.target.value) })}
                    className="w-full studio-slider"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-neutral-600 dark:text-neutral-400">Corner Smoothing</span>
                    <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                      {breeding.smoothing}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={breeding.smoothing}
                    onChange={(e) => onChangeBreeding({ smoothing: Number(e.target.value) })}
                    className="w-full studio-slider"
                  />
                </div>

                {(breeding.mode === 'cutout' ||
                  breeding.mode === 'harmonic' ||
                  isAlgorithmicMode(breeding.mode)) && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        {breeding.mode === 'cutout'
                          ? 'Cutout Scale'
                          : breeding.mode === 'harmonic'
                          ? 'Harmonic Depth'
                          : 'Core / Inner Scale'}
                      </span>
                      <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                        {breeding.innerScale}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={76}
                      value={breeding.innerScale}
                      onChange={(e) => onChangeBreeding({ innerScale: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>
                )}

                {!isAlgorithmicMode(breeding.mode) && (
                  <div>
                    <span className="block text-xs text-neutral-600 dark:text-neutral-400 mb-1.5">
                      Symmetry Folds
                    </span>
                    <div className="grid grid-cols-6 gap-1">
                      {SYMMETRY_OPTIONS.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => onChangeBreeding({ symmetryFolds: f })}
                          className={`py-1 text-xs font-mono-num rounded border transition-colors ${
                            breeding.symmetryFolds === f
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                              : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                          }`}
                        >
                          {f === 0 ? 'Off' : `${f}×`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Construction Breeding Grid Map */}
            <section className={`${pad} space-y-3.5`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Grid className="w-3.5 h-3.5 text-neutral-500" />
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Breeding Grid Map
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeGridMap({ enabled: !gridMap.enabled })}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                    gridMap.enabled
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-neutral-100 dark:bg-[#1E232B] text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {gridMap.enabled ? 'Active' : 'Off'}
                </button>
              </div>

              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Constrain bred geometry directly onto architectural construction grid intersections.
              </p>

              {/* 8 Visual Blueprint Grid Systems */}
              <div className="grid grid-cols-4 gap-1.5">
                {GRID_MAP_CATALOG.map((g) => {
                  const active = gridMap.enabled && gridMap.type === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      title={g.desc}
                      onClick={() => onChangeGridMap({ enabled: true, type: g.id })}
                      className={`flex flex-col items-center p-1.5 rounded-lg border transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-neutral-200 dark:border-[#252A33] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                      }`}
                    >
                      <svg width={32} height={32} viewBox="0 0 40 40" className="mb-1">
                        <path
                          d={gridMiniPaths[g.id]}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={0.9}
                          strokeOpacity={active ? 0.95 : 0.65}
                        />
                      </svg>
                      <span className="text-[10px] font-medium truncate max-w-full">{g.label}</span>
                    </button>
                  );
                })}
              </div>

              {gridMap.enabled && (
                <div className="space-y-3 pt-1">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-neutral-600 dark:text-neutral-400">Grid Divisions</span>
                      <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                        {gridMap.subdivisions}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={16}
                      step={2}
                      value={gridMap.subdivisions}
                      onChange={(e) => onChangeGridMap({ subdivisions: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-neutral-600 dark:text-neutral-400">Constraint Snap</span>
                      <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                        {gridMap.pixelPerfect ? '100% (Locked)' : `${gridMap.strength}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      disabled={Boolean(gridMap.pixelPerfect)}
                      value={gridMap.pixelPerfect ? 100 : gridMap.strength}
                      onChange={(e) => onChangeGridMap({ strength: Number(e.target.value) })}
                      className="w-full studio-slider disabled:opacity-45"
                    />
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <label className="flex items-start justify-between gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer p-2 rounded-lg border border-neutral-200 dark:border-[#252A33] bg-neutral-50/70 dark:bg-[#181C23]">
                      <span className="flex flex-col">
                        <span className="font-medium text-neutral-900 dark:text-neutral-100">
                          Pixel Perfect
                        </span>
                        <span className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
                          Snap to nearest grid cell, half-cell fill, or crisp 45° diagonal edge.
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(gridMap.pixelPerfect)}
                        onChange={(e) => onChangeGridMap({ pixelPerfect: e.target.checked })}
                        className="accent-[var(--accent)] rounded mt-0.5 shrink-0"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400 cursor-pointer">
                      <span>Show Blueprint Overlay</span>
                      <input
                        type="checkbox"
                        checked={gridMap.showOverlay}
                        onChange={(e) => onChangeGridMap({ showOverlay: e.target.checked })}
                        className="accent-[var(--accent)] rounded"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'shape' && (
          <>
            {/* Shape Geometry Derivatives (Sides, Fractions, Oval/Aspect) */}
            <section className={`${pad} border-b border-neutral-200 dark:border-[#252A33] space-y-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Geometry & Fractions
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onChangeShapeModifiers({
                      sweepAngle: 360,
                      sliceOffset: 0,
                      aspectX: 1,
                      aspectY: 1,
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-[var(--accent)]"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>

              {!selectedElement ? (
                <p className="text-xs text-neutral-500">
                  Select any shape on the canvas to adjust vertices, fractions, 3D mode, or overlap interactions.
                </p>
              ) : (
                <div className="space-y-4">
                  {/* Dynamic Sides / Star Points (3..16) */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        Sides / Star Points
                      </span>
                      <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                        {mods.sides ?? 6}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={16}
                      value={mods.sides ?? 6}
                      onChange={(e) => onChangeShapeModifiers({ sides: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>

                  {/* Inner Valley Depth (for stars, clovers, crosses) */}
                  {(selectedElement.shape.primitiveType?.startsWith('star') ||
                    selectedElement.shape.primitiveType === 'clover' ||
                    selectedElement.shape.primitiveType === 'cross') && (
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">Inner Depth</span>
                        <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                          {Math.round((mods.innerRadius ?? 0.45) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={18}
                        max={85}
                        value={Math.round((mods.innerRadius ?? 0.45) * 100)}
                        onChange={(e) =>
                          onChangeShapeModifiers({ innerRadius: Number(e.target.value) / 100 })
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  {/* Fraction Slices (1/1, 3/4, 2/3, 1/2, 1/3, 1/4) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        Fraction Derivative
                      </span>
                      <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                        {mods.sweepAngle}°
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {FRACTION_PRESETS.map((fp) => (
                        <button
                          key={fp.label}
                          type="button"
                          onClick={() => onChangeShapeModifiers({ sweepAngle: fp.sweep })}
                          className={`py-1 text-[11px] font-mono-num rounded border transition-colors ${
                            mods.sweepAngle === fp.sweep
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                              : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                          }`}
                        >
                          {fp.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={360}
                      step={5}
                      value={mods.sweepAngle}
                      onChange={(e) => onChangeShapeModifiers({ sweepAngle: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                    {mods.sweepAngle < 360 && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-neutral-600 dark:text-neutral-400">Slice Angle</span>
                          <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                            {mods.sliceOffset}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={15}
                          value={mods.sliceOffset}
                          onChange={(e) =>
                            onChangeShapeModifiers({ sliceOffset: Number(e.target.value) })
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    )}
                  </div>

                  {/* Aspect Ratio (Circle -> Oval, Square -> Rect, etc.) */}
                  <div className="space-y-2">
                    <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                      Aspect Proportion (Oval / Stretch)
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {ASPECT_PRESETS.map((ap) => {
                        const active =
                          Math.abs(mods.aspectX - ap.x) < 0.05 &&
                          Math.abs(mods.aspectY - ap.y) < 0.05;
                        return (
                          <button
                            key={ap.label}
                            type="button"
                            onClick={() => onChangeShapeModifiers({ aspectX: ap.x, aspectY: ap.y })}
                            className={`py-1 px-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {ap.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-neutral-500">Width</span>
                          <span className="font-mono-num">{Math.round(mods.aspectX * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={45}
                          max={175}
                          value={Math.round(mods.aspectX * 100)}
                          onChange={(e) =>
                            onChangeShapeModifiers({ aspectX: Number(e.target.value) / 100 })
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-neutral-500">Height</span>
                          <span className="font-mono-num">{Math.round(mods.aspectY * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={45}
                          max={175}
                          value={Math.round(mods.aspectY * 100)}
                          onChange={(e) =>
                            onChangeShapeModifiers({ aspectY: Number(e.target.value) / 100 })
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Geometric Overlap / Intersection Interaction Modes */}
            {selectedElement && (
              <section className={`${pad} border-b border-neutral-200 dark:border-[#252A33] space-y-3`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Shape Overlap Mode
                  </h2>
                  <span className="text-[11px] text-neutral-500 capitalize">{overlapMode}</span>
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Controls geometric intersection where this shape overlaps layers below it.
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {OVERLAP_MODES.map((om) => (
                    <button
                      key={om.id}
                      type="button"
                      title={om.desc}
                      onClick={() => onUpdateSelectedElement({ overlapMode: om.id }, true)}
                      className={`px-2 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        overlapMode === om.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                      }`}
                    >
                      {om.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Simple 3D Vector Mode */}
            {selectedElement && (
              <section className={`${pad} border-b border-neutral-200 dark:border-[#252A33] space-y-3.5`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-neutral-500" />
                    <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      Simple 3D Object Mode
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateExtrude({ enabled: !extrude.enabled })}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                      extrude.enabled
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-neutral-100 dark:bg-[#1E232B] text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {extrude.enabled ? '3D On' : 'Off'}
                  </button>
                </div>

                {extrude.enabled && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#1A1E25] rounded-lg">
                      {(
                        [
                          { id: 'wireframe', label: 'Isometric' },
                          { id: 'shaded', label: 'Shaded' },
                          { id: 'slices', label: 'Slices' },
                        ] as { id: Extrude3DStyle; label: string }[]
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => updateExtrude({ style: st.id })}
                          className={`py-1 text-xs font-medium rounded-md transition-colors ${
                            extrude.style === st.id
                              ? 'bg-white dark:bg-[#252A33] text-neutral-900 dark:text-white shadow-xs'
                              : 'text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">Extrude Depth</span>
                        <span className="font-mono-num">{extrude.depth}px</span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={36}
                        value={extrude.depth}
                        onChange={(e) => updateExtrude({ depth: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">Isometric Tilt</span>
                        <span className="font-mono-num">{extrude.tilt}°</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={78}
                        value={extrude.tilt}
                        onChange={(e) => updateExtrude({ tilt: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">Direction Angle</span>
                        <span className="font-mono-num">{extrude.angle}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={15}
                        value={extrude.angle}
                        onChange={(e) => updateExtrude({ angle: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </div>

                    {extrude.style === 'slices' && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-neutral-600 dark:text-neutral-400">Layer Slices</span>
                          <span className="font-mono-num">{extrude.slices}</span>
                        </div>
                        <input
                          type="range"
                          min={3}
                          max={12}
                          value={extrude.slices}
                          onChange={(e) => updateExtrude({ slices: Number(e.target.value) })}
                          className="w-full studio-slider"
                        />
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Illustrator Transform Effect Entry */}
            {selectedElement && (
              <section className={`${pad} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Transform Effect
                  </h2>
                  {selectedElement.transformEffect?.enabled && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSelectedElement(
                          { transformEffect: { ...DEFAULT_TRANSFORM_EFFECT } },
                          true
                        )
                      }
                      className="text-[11px] text-red-600 dark:text-red-400 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onOpenTransformEffect}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-800 dark:text-neutral-200 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>
                    {selectedElement.transformEffect?.enabled
                      ? `Edit Transform (${selectedElement.transformEffect.copies} copies)`
                      : 'Open Transform Effect...'}
                  </span>
                </button>
              </section>
            )}
          </>
        )}

        {tab === 'style' && (
          <>
            {/* Style & Color */}
            <section className={`${pad} border-b border-neutral-200 dark:border-[#252A33] space-y-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  {selectedElement ? 'Selected Object Style' : 'Default Style'}
                </h2>
                {selectedElement && (
                  <span className="text-[11px] text-neutral-500 truncate max-w-[110px]">
                    {selectedElement.name}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#1A1E25] rounded-lg">
                {(
                  [
                    { id: 'solid', label: 'Solid' },
                    { id: 'gradient', label: 'Gradient' },
                    { id: 'none', label: 'Outline' },
                  ] as { id: FillType; label: string }[]
                ).map((ft) => (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() =>
                      onChangeStyle({
                        fillType: ft.id,
                        strokeWidth:
                          ft.id === 'none' && activeStyle.strokeWidth === 0
                            ? 3
                            : activeStyle.strokeWidth,
                      })
                    }
                    className={`py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      activeStyle.fillType === ft.id
                        ? 'bg-white dark:bg-[#252A33] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {ft.label}
                  </button>
                ))}
              </div>

              {activeStyle.fillType !== 'none' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-neutral-600 dark:text-neutral-400">
                      {activeStyle.fillType === 'gradient' ? 'Start Color' : 'Fill Color'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={activeStyle.fillColor}
                        onChange={(e) => onChangeStyle({ fillColor: e.target.value })}
                        className="w-6 h-6 rounded border border-neutral-300 dark:border-[#343B47] cursor-pointer bg-transparent"
                      />
                      <span className="font-mono-num text-[11px] text-neutral-700 dark:text-neutral-300 uppercase">
                        {activeStyle.fillColor}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {QUICK_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onChangeStyle({ fillColor: hex })}
                        className={`w-5 h-5 rounded-md border transition-transform ${
                          activeStyle.fillColor.toLowerCase() === hex.toLowerCase()
                            ? 'border-[var(--accent)] scale-110 ring-1 ring-[var(--accent)]'
                            : 'border-neutral-300 dark:border-[#343B47]'
                        }`}
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>

                  {activeStyle.fillType === 'gradient' && (
                    <div className="pt-2 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-neutral-600 dark:text-neutral-400">
                          End Color
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={activeStyle.gradientColor2}
                            onChange={(e) => onChangeStyle({ gradientColor2: e.target.value })}
                            className="w-6 h-6 rounded border border-neutral-300 dark:border-[#343B47] cursor-pointer bg-transparent"
                          />
                          <span className="font-mono-num text-[11px] text-neutral-700 dark:text-neutral-300 uppercase">
                            {activeStyle.gradientColor2}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-neutral-600 dark:text-neutral-400">
                            Gradient Angle
                          </span>
                          <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                            {activeStyle.gradientAngle}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={15}
                          value={activeStyle.gradientAngle}
                          onChange={(e) => onChangeStyle({ gradientAngle: Number(e.target.value) })}
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                  )}

                  {/* Multi-Color Palette for Algorithmic & Modular Shapes */}
                  <div className="pt-2.5 border-t border-neutral-200/80 dark:border-[#252A33] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        Multi-Color Palette
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeStyle({
                            multiColor: activeStyle.multiColor === false,
                            palette: activeStyle.palette ?? DEFAULT_MULTI_PALETTE,
                          })
                        }
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors ${
                          activeStyle.multiColor !== false
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-neutral-100 dark:bg-[#1E232B] text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {activeStyle.multiColor !== false ? 'Multi' : 'Mono'}
                      </button>
                    </div>

                    {activeStyle.multiColor !== false && (
                      <>
                        {/* Max Colors Limiter (1 to 5 colors) */}
                        <div>
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="text-neutral-600 dark:text-neutral-400">
                              Max Colors
                            </span>
                            <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                              {Math.max(1, Math.min(5, activeStyle.maxColors ?? 5))} / 5
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-1">
                            {[1, 2, 3, 4, 5].map((count) => {
                              const currentMax = Math.max(1, Math.min(5, activeStyle.maxColors ?? 5));
                              return (
                                <button
                                  key={count}
                                  type="button"
                                  onClick={() =>
                                    onChangeStyle({
                                      maxColors: count,
                                      multiColor: true,
                                    })
                                  }
                                  className={`py-1 text-xs font-mono-num rounded border transition-colors ${
                                    currentMax === count
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                      : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                                  }`}
                                >
                                  {count}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          {STUDIO_PALETTES.map((pal) => {
                            const currPal = activeStyle.palette ?? DEFAULT_MULTI_PALETTE;
                            const isCurrent = currPal[0] === pal.colors[0] && currPal[1] === pal.colors[1];
                            return (
                              <button
                                key={pal.id}
                                type="button"
                                onClick={() =>
                                  onChangeStyle({
                                    multiColor: true,
                                    palette: [...pal.colors.slice(0, 5)],
                                    fillColor: pal.colors[0],
                                    gradientColor2: pal.colors[1],
                                  })
                                }
                                className={`flex flex-col gap-1 p-1.5 rounded-md border text-left transition-colors ${
                                  isCurrent
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                    : 'border-neutral-200 dark:border-[#252A33] hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                                }`}
                              >
                                <div className="flex items-center gap-0.5 w-full h-2.5 rounded-xs overflow-hidden">
                                  {pal.colors.slice(0, 5).map((c, cIdx) => (
                                    <span
                                      key={cIdx}
                                      className="flex-1 h-full"
                                      style={{ backgroundColor: c }}
                                    />
                                  ))}
                                </div>
                                <span className="text-[10px] font-medium text-neutral-700 dark:text-neutral-300 truncate">
                                  {pal.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-0.5">
                          {(activeStyle.palette ?? DEFAULT_MULTI_PALETTE).slice(0, 5).map((hex, idx) => {
                            const currentMax = Math.max(1, Math.min(5, activeStyle.maxColors ?? 5));
                            const isActiveSlot = idx < currentMax;
                            return (
                              <input
                                key={idx}
                                type="color"
                                value={hex}
                                title={
                                  isActiveSlot
                                    ? `Active color slot ${idx + 1}`
                                    : `Slot ${idx + 1} (inactive — raise Max Colors to enable)`
                                }
                                onChange={(e) => {
                                  const next = [...(activeStyle.palette ?? DEFAULT_MULTI_PALETTE)].slice(0, 5);
                                  next[idx] = e.target.value;
                                  onChangeStyle({
                                    multiColor: true,
                                    palette: next,
                                    fillColor: idx === 0 ? e.target.value : activeStyle.fillColor,
                                  });
                                }}
                                className={`w-8 h-6 rounded border border-neutral-300 dark:border-[#343B47] cursor-pointer bg-transparent transition-opacity ${
                                  isActiveSlot ? 'opacity-100' : 'opacity-30'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-neutral-600 dark:text-neutral-400">Stroke</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={activeStyle.strokeColor}
                      onChange={(e) => onChangeStyle({ strokeColor: e.target.value })}
                      className="w-6 h-6 rounded border border-neutral-300 dark:border-[#343B47] cursor-pointer bg-transparent"
                    />
                    <span className="font-mono-num text-[11px] text-neutral-700 dark:text-neutral-300">
                      {activeStyle.strokeWidth}px
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={activeStyle.strokeWidth}
                  onChange={(e) => onChangeStyle({ strokeWidth: Number(e.target.value) })}
                  className="w-full studio-slider"
                />

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-neutral-600 dark:text-neutral-400">Opacity</span>
                    <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                      {Math.round(activeStyle.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(activeStyle.opacity * 100)}
                    onChange={(e) => onChangeStyle({ opacity: Number(e.target.value) / 100 })}
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </section>

            {/* Position & Transform */}
            {selectedElement && (
              <section className={`${pad} border-b border-neutral-200 dark:border-[#252A33] space-y-3`}>
                <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Transform
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B]">
                    <span className="text-[11px] text-neutral-500">X</span>
                    <input
                      type="number"
                      value={Math.round(selectedElement.x)}
                      onChange={(e) =>
                        onUpdateSelectedElement({ x: Number(e.target.value) || 0 }, true)
                      }
                      className="w-14 text-right font-mono-num text-xs bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B]">
                    <span className="text-[11px] text-neutral-500">Y</span>
                    <input
                      type="number"
                      value={Math.round(selectedElement.y)}
                      onChange={(e) =>
                        onUpdateSelectedElement({ y: Number(e.target.value) || 0 }, true)
                      }
                      className="w-14 text-right font-mono-num text-xs bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B]">
                    <span className="text-[11px] text-neutral-500">Scale</span>
                    <input
                      type="number"
                      min={15}
                      max={220}
                      value={Math.round(selectedElement.scale * 100)}
                      onChange={(e) =>
                        onUpdateSelectedElement(
                          {
                            scale: Math.max(
                              0.15,
                              Math.min(2.2, (Number(e.target.value) || 100) / 100)
                            ),
                          },
                          true
                        )
                      }
                      className="w-14 text-right font-mono-num text-xs bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B]">
                    <span className="text-[11px] text-neutral-500">Rotate</span>
                    <input
                      type="number"
                      value={Math.round(selectedElement.rotation)}
                      onChange={(e) =>
                        onUpdateSelectedElement({ rotation: Number(e.target.value) || 0 }, true)
                      }
                      className="w-14 text-right font-mono-num text-xs bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none"
                    />
                  </label>
                </div>
              </section>
            )}

            {/* Image Masking */}
            {selectedElement && (uploadedAssets.length > 0 || selectedElement.imageFillUrl) && (
              <section className={`${pad} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-neutral-500" />
                    <span>Image Mask</span>
                  </h2>
                  {selectedElement.imageFillUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSelectedElement(
                          { imageFillUrl: undefined, imageTintOpacity: 0 },
                          true
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 hover:underline"
                    >
                      <X className="w-3 h-3" />
                      Remove
                    </button>
                  )}
                </div>

                {uploadedAssets.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {uploadedAssets.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() =>
                          onUpdateSelectedElement(
                            { imageFillUrl: asset.previewUrl, imageFillScale: 1 },
                            true
                          )
                        }
                        className={`p-0.5 rounded-md border transition-colors ${
                          selectedElement.imageFillUrl === asset.previewUrl
                            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                            : 'border-neutral-200 dark:border-[#2A303B]'
                        }`}
                        title={`Mask ${asset.name} inside this shape`}
                      >
                        <img
                          src={asset.previewUrl}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {selectedElement.imageFillUrl && (
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">Image Scale</span>
                        <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                          {Math.round((selectedElement.imageFillScale ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={60}
                        max={220}
                        value={Math.round((selectedElement.imageFillScale ?? 1) * 100)}
                        onChange={(e) =>
                          onUpdateSelectedElement(
                            { imageFillScale: Number(e.target.value) / 100 },
                            false
                          )
                        }
                        className="w-full studio-slider"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-neutral-600 dark:text-neutral-400">Color Tint</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={selectedElement.imageTint ?? activeStyle.fillColor}
                            onChange={(e) =>
                              onUpdateSelectedElement({ imageTint: e.target.value }, true)
                            }
                            className="w-5 h-5 rounded border border-neutral-300 dark:border-[#343B47] cursor-pointer"
                          />
                          <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                            {Math.round((selectedElement.imageTintOpacity ?? 0) * 100)}%
                          </span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={Math.round((selectedElement.imageTintOpacity ?? 0) * 100)}
                        onChange={(e) =>
                          onUpdateSelectedElement(
                            {
                              imageTint: selectedElement.imageTint ?? activeStyle.fillColor,
                              imageTintOpacity: Number(e.target.value) / 100,
                            },
                            false
                          )
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
