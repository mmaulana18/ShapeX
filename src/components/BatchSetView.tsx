import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  BatchConfig,
  BatchItem,
  BreedingParams,
  ElementStyle,
  ExportFormat,
  GridMapConfig,
  ShapeDNA,
} from '../types/studio';
import { generateConsistentBatch } from '../lib/geometryEngine';
import { STUDIO_PALETTES } from '../lib/mathCompositionEngine';
import {
  ARTBOARD_SIZE_OPTIONS,
  getBatchPerformanceLimits,
} from '../lib/performanceGuard';
import {
  buildSingleShapeSvgString,
  exportBatchZip,
  exportSingleAsset,
  type ZipProgress,
} from '../lib/exportEngine';
import { ShapeThumbnail } from './ShapeThumbnail';

interface BatchSetViewProps {
  anchorShape: ShapeDNA;
  partnerPool: ShapeDNA[];
  baseStyle: ElementStyle;
  baseBreeding: BreedingParams;
  gridMap: GridMapConfig;
  config: BatchConfig;
  theme: 'light' | 'dark';
  onChangeConfig: (patch: Partial<BatchConfig>) => void;
  onSendItemToCanvas: (item: BatchItem) => void;
}

const FORMAT_OPTIONS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: 'svg', label: 'SVG', hint: 'Vector' },
  { id: 'png', label: 'PNG', hint: 'Alpha' },
  { id: 'jpg', label: 'JPG', hint: 'Compact' },
  { id: 'webp', label: 'WebP', hint: 'Modern' },
];

export const BatchSetView: React.FC<BatchSetViewProps> = ({
  anchorShape,
  partnerPool,
  baseStyle,
  baseBreeding,
  gridMap,
  config,
  theme,
  onChangeConfig,
  onSendItemToCanvas,
}) => {
  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);
  const [exportDoneMsg, setExportDoneMsg] = useState<string | null>(null);

  const perfLimits = useMemo(
    () => getBatchPerformanceLimits(config.artboardSize, config.formats, config.count),
    [config.artboardSize, config.formats, config.count]
  );

  useEffect(() => {
    if (config.count > perfLimits.maxBatchCount) {
      onChangeConfig({ count: perfLimits.maxBatchCount });
    }
  }, [perfLimits.maxBatchCount, config.count, onChangeConfig]);

  const effectiveConfig = useMemo(
    () => ({
      ...config,
      count: Math.min(config.count, perfLimits.maxBatchCount),
    }),
    [config, perfLimits.maxBatchCount]
  );

  const items = useMemo(() => {
    const generated = generateConsistentBatch(
      anchorShape,
      partnerPool,
      baseStyle,
      baseBreeding,
      effectiveConfig
    );
    return generated.map((item) => ({
      ...item,
      excluded: Boolean(excludedIds[item.id]),
    }));
  }, [anchorShape, partnerPool, baseStyle, baseBreeding, effectiveConfig, excludedIds]);

  const activeItems = useMemo(() => items.filter((it) => !it.excluded), [items]);
  const inspectedItem =
    items.find((it) => it.id === inspectedId) ?? activeItems[0] ?? items[0] ?? null;

  const toggleFormat = (fmt: ExportFormat) => {
    const exists = config.formats.includes(fmt);
    if (exists && config.formats.length === 1) return;
    const next = exists
      ? config.formats.filter((f) => f !== fmt)
      : [...config.formats, fmt];
    onChangeConfig({ formats: next });
  };

  const toggleExclude = (id: string) => {
    setExcludedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updatePaletteColor = (idx: number, hex: string) => {
    const next = [...config.palette];
    next[idx] = hex;
    onChangeConfig({ palette: next });
  };

  const addPaletteColor = () => {
    if (config.palette.length >= 5) return;
    onChangeConfig({ palette: [...config.palette, '#0EA5E9'] });
  };

  const removePaletteColor = (idx: number) => {
    if (config.palette.length <= 1) return;
    onChangeConfig({ palette: config.palette.filter((_, i) => i !== idx) });
  };

  const handleExportZip = async () => {
    if (activeItems.length === 0 || isExporting) return;
    setIsExporting(true);
    setExportDoneMsg(null);
    setZipProgress({ completed: 0, total: activeItems.length * config.formats.length, currentFile: '' });
    try {
      await exportBatchZip(items, effectiveConfig, gridMap, (p) => setZipProgress(p));
      setExportDoneMsg(
        `${activeItems.length} assets (${config.formats.map((f) => f.toUpperCase()).join(' + ')}) packaged to ZIP.`
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSingleItem = async (item: BatchItem, fmt: ExportFormat) => {
    const svg = buildSingleShapeSvgString(
      item.shape,
      item.style,
      effectiveConfig.artboardSize,
      effectiveConfig.backgroundColor,
      item.rotation,
      gridMap
    );
    await exportSingleAsset(
      svg,
      effectiveConfig.artboardSize,
      fmt,
      item.name,
      effectiveConfig.backgroundColor
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-neutral-50 dark:bg-[#0D0F12]">
      {/* Left Configuration Sidebar */}
      <aside className="w-full lg:w-[320px] shrink-0 bg-white dark:bg-[#13161B] border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-[#252A33] overflow-y-auto p-5 space-y-5">
        <div>
          <h1 className="text-base font-semibold text-neutral-900 dark:text-white">
            Consistent Asset Pack
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Generate up to 100 100%-unique geometric shapes sharing your active style, max-5 palette, and grid system.
          </p>
        </div>

        {/* Pack Name & Quantity */}
        <div className="space-y-3 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
          <label className="block">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Pack Name
            </span>
            <input
              type="text"
              value={config.packName}
              onChange={(e) => onChangeConfig({ packName: e.target.value })}
              placeholder="shape-pack"
              className="mt-1 w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[var(--accent)]"
            />
          </label>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-neutral-700 dark:text-neutral-300 font-medium">
                Asset Count
              </span>
              <span className="font-mono-num font-semibold text-neutral-900 dark:text-white">
                {effectiveConfig.count} / {perfLimits.maxBatchCount} pcs
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={perfLimits.maxBatchCount}
              value={effectiveConfig.count}
              onChange={(e) => onChangeConfig({ count: Number(e.target.value) })}
              className="w-full studio-slider"
            />
            <div className="flex items-center justify-between text-[11px] text-neutral-400 font-mono-num mt-1">
              <span>1</span>
              <span>{Math.round(perfLimits.maxBatchCount / 2)}</span>
              <span>{perfLimits.maxBatchCount}</span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Generator Engine
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 dark:bg-[#1A1E25] rounded-lg">
              {(
                [
                  { id: 'element-sheet', label: 'Element Sheet' },
                  { id: 'current', label: 'Active Engine' },
                ] as const
              ).map((scope) => {
                const active = (config.algorithmScope ?? 'element-sheet') === scope.id;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => onChangeConfig({ algorithmScope: scope.id })}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#252A33] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                  >
                    {scope.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
              {(config.algorithmScope ?? 'element-sheet') === 'element-sheet'
                ? 'Mixes Bauhaus, Rosette, Truchet, Superformula, Spirograph, Vortex, Stripes & Totem in one cohesive set.'
                : 'Generates variations strictly using your active Canvas breeding algorithm.'}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-neutral-700 dark:text-neutral-300 font-medium">
                Shape Variation
              </span>
              <span className="font-mono-num text-neutral-900 dark:text-neutral-100">
                {config.variationIntensity}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={config.variationIntensity}
              onChange={(e) => onChangeConfig({ variationIntensity: Number(e.target.value) })}
              className="w-full studio-slider"
            />
          </div>
        </div>

        {/* Artboard Size & Performance Guard */}
        <div className="space-y-3 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
          <label className="block">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Output Artboard Size
            </span>
            <select
              value={config.artboardSize}
              onChange={(e) => onChangeConfig({ artboardSize: Number(e.target.value) })}
              className="mt-1 w-full px-3 py-1.5 text-xs font-mono-num bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[var(--accent)]"
            >
              {ARTBOARD_SIZE_OPTIONS.map((opt) => (
                <option key={opt.size} value={opt.size}>
                  {opt.label} — {opt.tag}
                </option>
              ))}
            </select>
          </label>

          <div
            className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
              perfLimits.level === 'guarded'
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
                : perfLimits.level === 'moderate'
                ? 'bg-neutral-50 dark:bg-[#1A1E25] border-neutral-200 dark:border-[#2E3440] text-neutral-700 dark:text-neutral-300'
                : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {perfLimits.level === 'guarded' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <p className="leading-relaxed">{perfLimits.reason}</p>
          </div>
        </div>

        {/* Formats & Background */}
        <div className="space-y-3 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
          <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
            ZIP Export Formats
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {FORMAT_OPTIONS.map((f) => {
              const active = config.formats.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggleFormat(f.id)}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-neutral-200 dark:border-[#252A33] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className="text-[10px] opacity-75">{f.hint}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-neutral-600 dark:text-neutral-400">Artboard Backdrop</span>
            <div className="flex items-center gap-1.5">
              {(['transparent', '#FFFFFF', '#0F172A'] as const).map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => onChangeConfig({ backgroundColor: bg })}
                  className={`w-6 h-6 rounded-md border ${
                    config.backgroundColor === bg
                      ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                      : 'border-neutral-300 dark:border-[#343B47]'
                  } ${bg === 'transparent' ? 'checkerboard-light' : ''}`}
                  style={bg !== 'transparent' ? { backgroundColor: bg } : undefined}
                  title={bg === 'transparent' ? 'Transparent' : bg}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Palette (Strictly Max 5 Colors) */}
        <div className="space-y-3 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Pack Color Palette
            </span>
            {config.palette.length < 5 && (
              <button
                type="button"
                onClick={addPaletteColor}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                <Plus className="w-3 h-3" />
                Add
              </button>
            )}
          </div>

          {/* Max Colors Limiter (1 to 5 colors) */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="text-neutral-600 dark:text-neutral-400">Max Colors</span>
              <span className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                {Math.max(1, Math.min(5, config.maxColors ?? 5))} / 5 max
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((count) => {
                const currentMax = Math.max(1, Math.min(5, config.maxColors ?? 5));
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => onChangeConfig({ maxColors: count })}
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

          <div className="grid grid-cols-3 gap-1.5 pb-0.5">
            {STUDIO_PALETTES.map((pal) => (
              <button
                key={pal.id}
                type="button"
                onClick={() => onChangeConfig({ palette: [...pal.colors.slice(0, 5)] })}
                className="flex flex-col gap-1 p-1.5 rounded-md border border-neutral-200 dark:border-[#252A33] hover:border-[var(--accent)] transition-colors text-left"
                title={`Apply ${pal.label} palette`}
              >
                <div className="flex items-center gap-0.5 w-full h-2 rounded-xs overflow-hidden">
                  {pal.colors.slice(0, 5).map((c, cIdx) => (
                    <span key={cIdx} className="flex-1 h-full" style={{ backgroundColor: c }} />
                  ))}
                </div>
                <span className="text-[10px] text-neutral-600 dark:text-neutral-400 truncate">
                  {pal.label}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {config.palette.slice(0, 5).map((hex, idx) => {
              const currentMax = Math.max(1, Math.min(5, config.maxColors ?? 5));
              const active = idx < currentMax;
              return (
                <div
                  key={`${idx}-${hex}`}
                  className={`flex items-center gap-1 pl-1 pr-1.5 py-0.5 rounded-md border border-neutral-200 dark:border-[#2A303B] bg-neutral-50 dark:bg-[#1A1E25] transition-opacity ${
                    active ? 'opacity-100' : 'opacity-35'
                  }`}
                  title={
                    active
                      ? `Active pack color ${idx + 1}`
                      : `Inactive color ${idx + 1} (increase Max Colors to include)`
                  }
                >
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => updatePaletteColor(idx, e.target.value)}
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                  {config.palette.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePaletteColor(idx)}
                      className="text-neutral-400 hover:text-red-500"
                      title="Remove color"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Export ZIP CTA */}
        <div className="pt-4 border-t border-neutral-200 dark:border-[#252A33] space-y-2.5">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 font-mono-num">
            <span>Selected: {activeItems.length} pcs</span>
            <span>Est. ~{perfLimits.estimatedZipSizeLabel}</span>
          </div>

          <button
            type="button"
            disabled={isExporting || activeItems.length === 0}
            onClick={handleExportZip}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 transition-colors"
          >
            <Archive className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">
              {isExporting
                ? `Packaging ZIP (${zipProgress?.completed ?? 0}/${zipProgress?.total ?? 0})...`
                : `Download ${activeItems.length} Assets (ZIP)`}
            </span>
          </button>

          {isExporting && zipProgress && zipProgress.total > 0 && (
            <div className="space-y-1">
              <div className="w-full h-1.5 bg-neutral-200 dark:bg-[#252A33] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-150"
                  style={{
                    width: `${Math.round((zipProgress.completed / zipProgress.total) * 100)}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-neutral-500 font-mono-num truncate">
                {zipProgress.currentFile}
              </p>
            </div>
          )}

          {exportDoneMsg && !isExporting && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{exportDoneMsg}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Right Real-Time Preview Grid */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-white dark:bg-[#13161B] border-b border-neutral-200 dark:border-[#252A33]">
          <div className="flex items-center gap-4 min-w-0">
            {inspectedItem && (
              <>
                <div
                  className={`w-16 h-16 rounded-lg border border-neutral-200 dark:border-[#2A303B] flex items-center justify-center shrink-0 ${
                    config.backgroundColor === 'transparent'
                      ? theme === 'dark'
                        ? 'checkerboard-dark'
                        : 'checkerboard-light'
                      : ''
                  }`}
                  style={
                    config.backgroundColor !== 'transparent'
                      ? { backgroundColor: config.backgroundColor }
                      : undefined
                  }
                >
                  <ShapeThumbnail
                    shape={inspectedItem.shape}
                    size={52}
                    style={inspectedItem.style}
                    rotation={inspectedItem.rotation}
                    gridMap={gridMap}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                    Real-Time Preview · {inspectedItem.name}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 font-mono-num">
                    {config.artboardSize}×{config.artboardSize} px · {inspectedItem.shape.lineage} ·{' '}
                    {inspectedItem.style.fillColor}
                  </p>
                  <div className="mt-2 flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onSendItemToCanvas(inspectedItem)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-neutral-200 dark:border-[#2A303B] text-neutral-800 dark:text-neutral-200 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Edit on Canvas
                    </button>
                    {config.formats.slice(0, 2).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => handleDownloadSingleItem(inspectedItem, fmt)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-neutral-100 dark:bg-[#1E232B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-[#2A303B] transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3 h-3" />
                        Download {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setExcludedIds({});
                onChangeConfig({ seed: Math.floor(Math.random() * 999999) + 1 });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E232B] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate Set
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8 gap-3">
            {items.map((item) => {
              const isSelected = inspectedItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setInspectedId(item.id)}
                  className={`group relative flex flex-col rounded-lg border p-2.5 cursor-pointer transition-colors ${
                    item.excluded
                      ? 'opacity-40 border-neutral-200 dark:border-[#222730] bg-neutral-100/60 dark:bg-[#111419]'
                      : isSelected
                      ? 'border-[var(--accent)] bg-white dark:bg-[#171B22] ring-1 ring-[var(--accent)]'
                      : 'border-neutral-200 dark:border-[#252A33] bg-white dark:bg-[#14181E] hover:border-neutral-300 dark:hover:border-[#363D4A]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono-num text-[10px] text-neutral-400">
                      #{String(item.index).padStart(3, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExclude(item.id);
                      }}
                      title={item.excluded ? 'Include in ZIP' : 'Exclude from ZIP'}
                      className="p-0.5 rounded text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    >
                      {item.excluded ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                      )}
                    </button>
                  </div>

                  <div
                    className={`aspect-square w-full rounded-md flex items-center justify-center ${
                      config.backgroundColor === 'transparent'
                        ? theme === 'dark'
                          ? 'checkerboard-dark'
                          : 'checkerboard-light'
                        : ''
                    }`}
                    style={
                      config.backgroundColor !== 'transparent'
                        ? { backgroundColor: config.backgroundColor }
                        : undefined
                    }
                  >
                    <ShapeThumbnail
                      shape={item.shape}
                      size={74}
                      style={item.style}
                      rotation={item.rotation}
                      gridMap={gridMap}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 truncate">
                      {item.seedTag}
                    </span>
                    <Eye className="w-3 h-3 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};
