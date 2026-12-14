import type { ExportFormat } from '../types/studio';

export const DEFAULT_ARTBOARD_SIZE = 120;
export const MAX_BATCH_COUNT = 100;
export const MAX_UPLOAD_WORKING_DIM = 512;

export interface ArtboardSizeOption {
  size: number;
  label: string;
  tag: string;
}

export const ARTBOARD_SIZE_OPTIONS: ArtboardSizeOption[] = [
  { size: 64, label: '64 × 64 px', tag: 'Micro Icon' },
  { size: 120, label: '120 × 120 px', tag: 'Standard Fast' },
  { size: 256, label: '256 × 256 px', tag: 'UI Asset' },
  { size: 512, label: '512 × 512 px', tag: 'HD' },
  { size: 1024, label: '1024 × 1024 px', tag: '1K' },
  { size: 2048, label: '2048 × 2048 px', tag: '2K' },
  { size: 4096, label: '4096 × 4096 px', tag: '4K Ultra' },
];

export interface PerformanceLimit {
  maxBatchCount: number;
  isRestricted: boolean;
  level: 'optimal' | 'moderate' | 'guarded';
  reason: string;
  estimatedZipSizeLabel: string;
}

export function getBatchPerformanceLimits(
  artboardSize: number,
  formats: ExportFormat[],
  currentCount: number
): PerformanceLimit {
  const hasRaster = formats.some((f) => f === 'png' || f === 'jpg' || f === 'webp');

  let maxBatchCount = MAX_BATCH_COUNT;
  let level: PerformanceLimit['level'] = 'optimal';
  let reason = 'Optimal artboard size — export up to 100 assets smoothly without memory lag.';

  if (hasRaster) {
    if (artboardSize >= 4096) {
      maxBatchCount = 4;
      level = 'guarded';
      reason =
        '4K Guard Active: raster batch export is capped at 4 items to prevent browser memory lag.';
    } else if (artboardSize >= 2048) {
      maxBatchCount = 12;
      level = 'guarded';
      reason =
        '2K Resolution Guard: raster batch export is capped at 12 items for responsive performance.';
    } else if (artboardSize >= 1024) {
      maxBatchCount = 30;
      level = 'moderate';
      reason =
        '1K Resolution: raster batch export is capped at 30 items to keep rendering smooth.';
    } else if (artboardSize >= 512) {
      maxBatchCount = 60;
      level = 'moderate';
      reason =
        '512px Resolution: raster batch export is capped at 60 items for fast conversion.';
    }
  } else if (artboardSize >= 2048) {
    reason =
      'Vector-only SVG remains lightweight at any artboard dimension — supports full 100-item sets.';
  }

  const effectiveCount = Math.min(currentCount, maxBatchCount);
  const estimatedBytes = estimateBatchBytes(artboardSize, formats, effectiveCount);

  return {
    maxBatchCount,
    isRestricted: maxBatchCount < MAX_BATCH_COUNT,
    level,
    reason,
    estimatedZipSizeLabel: formatBytes(estimatedBytes),
  };
}

function estimateBatchBytes(
  artboardSize: number,
  formats: ExportFormat[],
  count: number
): number {
  let perItem = 0;
  for (const fmt of formats) {
    if (fmt === 'svg') {
      perItem += 2800;
    } else if (fmt === 'png') {
      perItem += Math.max(3500, artboardSize * artboardSize * 0.28);
    } else if (fmt === 'jpg') {
      perItem += Math.max(2500, artboardSize * artboardSize * 0.16);
    } else if (fmt === 'webp') {
      perItem += Math.max(2200, artboardSize * artboardSize * 0.14);
    }
  }
  return Math.round(perItem * count * 0.72);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function computeSafeWorkingDimensions(
  width: number,
  height: number,
  maxDim = MAX_UPLOAD_WORKING_DIM
): { width: number; height: number; wasDownscaled: boolean } {
  if (width <= maxDim && height <= maxDim) {
    return { width, height, wasDownscaled: false };
  }
  const scale = maxDim / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    wasDownscaled: true,
  };
}
