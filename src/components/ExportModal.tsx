import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Archive, Check, Copy, Download, X } from 'lucide-react';
import type { CanvasElement, ExportFormat, GridMapConfig } from '../types/studio';
import { buildArtboardSvgString, exportSingleAsset } from '../lib/exportEngine';
import { ARTBOARD_SIZE_OPTIONS } from '../lib/performanceGuard';

interface ExportModalProps {
  open: boolean;
  elements: CanvasElement[];
  artboardSize: number;
  artboardBg: string;
  gridMap: GridMapConfig;
  theme: 'light' | 'dark';
  onClose: () => void;
  onOpenBatchSet: () => void;
}

const FORMATS: { id: ExportFormat; label: string; note: string }[] = [
  { id: 'svg', label: 'SVG', note: 'Crisp infinite vector' },
  { id: 'png', label: 'PNG', note: 'Lossless with alpha' },
  { id: 'jpg', label: 'JPG', note: 'Solid backdrop, compact' },
  { id: 'webp', label: 'WebP', note: 'Optimized for web' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  elements,
  artboardSize,
  artboardBg,
  gridMap,
  theme,
  onClose,
  onOpenBatchSet,
}) => {
  const [format, setFormat] = useState<ExportFormat>('svg');
  const [outputSize, setOutputSize] = useState(artboardSize);
  const [bgColor, setBgColor] = useState(artboardBg);
  const [filename, setFilename] = useState('geometric-shape');
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedSvg, setCopiedSvg] = useState(false);

  useEffect(() => {
    if (open) {
      setOutputSize(artboardSize);
      setBgColor(artboardBg);
    }
  }, [open, artboardSize, artboardBg]);

  const effectiveBg = format === 'jpg' && bgColor === 'transparent' ? '#FFFFFF' : bgColor;

  const svgString = useMemo(
    () => buildArtboardSvgString(elements, artboardSize, outputSize, effectiveBg, gridMap),
    [elements, artboardSize, outputSize, effectiveBg, gridMap]
  );

  const previewDataUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`,
    [svgString]
  );

  if (!open) return null;

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await exportSingleAsset(svgString, outputSize, format, filename, effectiveBg);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopySvg = async () => {
    try {
      await navigator.clipboard.writeText(svgString);
      setCopiedSvg(true);
      setTimeout(() => setCopiedSvg(false), 1600);
    } catch {
      // Clipboard blocked in some iframe sandboxes
    }
  };

  const isHeavyRaster = format !== 'svg' && outputSize >= 2048;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label="Real-Time Preview and Export"
        className="relative z-10 w-full max-w-2xl rounded-xl border border-neutral-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-[#252A33]">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Real-Time Preview & Export
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Inspect exact output before downloading to SVG, PNG, JPG, or WebP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1E232B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-6 p-6 bg-neutral-50 dark:bg-[#0E1014] border-b md:border-b-0 md:border-r border-neutral-200 dark:border-[#252A33] flex flex-col items-center justify-center">
            <div
              className={`w-56 h-56 rounded-lg border border-neutral-200 dark:border-[#2A303B] flex items-center justify-center overflow-hidden shadow-xs ${
                effectiveBg === 'transparent'
                  ? theme === 'dark'
                    ? 'checkerboard-dark'
                    : 'checkerboard-light'
                  : ''
              }`}
              style={effectiveBg !== 'transparent' ? { backgroundColor: effectiveBg } : undefined}
            >
              <img
                src={previewDataUrl}
                alt="Export preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>

            <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400 font-mono-num">
              {outputSize} × {outputSize} px · {format.toUpperCase()} ·{' '}
              {effectiveBg === 'transparent' ? 'Transparent' : effectiveBg}
            </p>

            {format === 'svg' && (
              <button
                type="button"
                onClick={handleCopySvg}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-[#1A1E25] transition-colors"
              >
                {copiedSvg ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedSvg ? 'SVG Copied' : 'Copy SVG Code'}
              </button>
            )}
          </div>

          <div className="md:col-span-6 p-5 space-y-4">
            <label className="block">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                File Name
              </span>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="mt-1 w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <div>
              <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                File Format
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFormat(f.id)}
                    className={`p-2 rounded-lg border text-left transition-colors ${
                      format === f.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-neutral-200 dark:border-[#252A33] hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold ${
                        format === f.id
                          ? 'text-[var(--accent)]'
                          : 'text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      {f.label}
                    </p>
                    <p className="text-[10px] text-neutral-500 dark:text-neutral-400">{f.note}</p>
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Output Resolution
              </span>
              <select
                value={outputSize}
                onChange={(e) => setOutputSize(Number(e.target.value))}
                className="mt-1 w-full px-3 py-1.5 text-xs font-mono-num bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[var(--accent)]"
              >
                {ARTBOARD_SIZE_OPTIONS.map((opt) => (
                  <option key={opt.size} value={opt.size}>
                    {opt.label} — {opt.tag}
                  </option>
                ))}
              </select>
            </label>

            {isHeavyRaster && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  High raster resolution ({outputSize}px) is best suited for single exports. Use 120×120 px or SVG for batch sets to prevent lag.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-neutral-600 dark:text-neutral-400">Backdrop</span>
              <div className="flex items-center gap-1.5">
                {(['transparent', '#FFFFFF', '#0F172A'] as const).map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    disabled={format === 'jpg' && bg === 'transparent'}
                    onClick={() => setBgColor(bg)}
                    className={`w-6 h-6 rounded-md border disabled:opacity-30 ${
                      effectiveBg === bg
                        ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                        : 'border-neutral-300 dark:border-[#343B47]'
                    } ${bg === 'transparent' ? 'checkerboard-light' : ''}`}
                    style={bg !== 'transparent' ? { backgroundColor: bg } : undefined}
                  />
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-200 dark:border-[#252A33] space-y-2">
              <button
                type="button"
                disabled={isDownloading || elements.length === 0}
                onClick={handleDownload}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-50 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isDownloading
                    ? 'Preparing file...'
                    : `Download ${format.toUpperCase()} (${outputSize}×${outputSize}px)`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBatchSet();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25] transition-colors"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Need 1–100 consistent variations? Open Batch ZIP</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
