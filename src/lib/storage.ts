import type { AppearanceSettings, StudioPreset } from '../types/studio';
import { breedShapes, createPrimitiveShape } from './geometryEngine';

const PRESETS_KEY = 'bentuklab_presets_v1';
const APPEARANCE_KEY = 'bentuklab_appearance_v1';

export interface AccentSwatch {
  id: string;
  label: string;
  hex: string;
  hoverHex: string;
}

export const ACCENT_SWATCHES: AccentSwatch[] = [
  { id: 'cobalt', label: 'Cobalt Blue', hex: '#2563EB', hoverHex: '#1D4ED8' },
  { id: 'emerald', label: 'Emerald', hex: '#059669', hoverHex: '#047857' },
  { id: 'amber', label: 'Amber', hex: '#D97706', hoverHex: '#B45309' },
  { id: 'crimson', label: 'Crimson', hex: '#DC2626', hoverHex: '#B91C1C' },
  { id: 'teal', label: 'Deep Teal', hex: '#0D9488', hoverHex: '#0F766E' },
  { id: 'graphite', label: 'Graphite', hex: '#3F3F46', hoverHex: '#27272A' },
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'dark',
  accentColor: '#2563EB',
  layout: 'standard',
  gridPattern: 'dots',
  density: 'comfortable',
};

export function createBuiltInPresets(): StudioPreset[] {
  const circle = createPrimitiveShape('circle');
  const triangle = createPrimitiveShape('triangle');
  const hexagon = createPrimitiveShape('hexagon');
  const star5 = createPrimitiveShape('star5');
  const cross = createPrimitiveShape('cross');
  const diamond = createPrimitiveShape('diamond');

  const p1Breeding = {
    mode: 'morph' as const,
    ratio: 48,
    rotationB: 30,
    smoothing: 58,
    symmetryFolds: 0,
    innerScale: 45,
  };

  const p2Breeding = {
    mode: 'cutout' as const,
    ratio: 35,
    rotationB: 45,
    smoothing: 14,
    symmetryFolds: 0,
    innerScale: 48,
  };

  const p3Breeding = {
    mode: 'symmetry' as const,
    ratio: 52,
    rotationB: 60,
    smoothing: 72,
    symmetryFolds: 6,
    innerScale: 44,
  };

  const p4Breeding = {
    mode: 'harmonic' as const,
    ratio: 55,
    rotationB: 15,
    smoothing: 20,
    symmetryFolds: 4,
    innerScale: 52,
  };

  return [
    {
      id: 'builtin-minimalis',
      name: 'Minimalist Geometry',
      description: 'Circle × Triangle smooth morph tuned for clean 120×120 px icon sets.',
      createdAt: 1700000001000,
      isBuiltIn: true,
      breeding: p1Breeding,
      style: {
        fillType: 'solid',
        fillColor: '#2563EB',
        gradientColor2: '#0EA5E9',
        gradientAngle: 135,
        strokeColor: '#0F172A',
        strokeWidth: 0,
        opacity: 1,
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: ['#2563EB', '#0F172A', '#3B82F6', '#475569'],
      sampleShape: breedShapes(circle, triangle, p1Breeding, 'preset-sample-1'),
    },
    {
      id: 'builtin-monogram',
      name: 'Hollow Monogram',
      description: 'Hexagon cutout with crisp Diamond cavity for marks and emblems.',
      createdAt: 1700000002000,
      isBuiltIn: true,
      breeding: p2Breeding,
      style: {
        fillType: 'solid',
        fillColor: '#18181B',
        gradientColor2: '#52525B',
        gradientAngle: 90,
        strokeColor: '#18181B',
        strokeWidth: 0,
        opacity: 1,
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: ['#18181B', '#3F3F46', '#71717A', '#09090B'],
      sampleShape: breedShapes(hexagon, diamond, p2Breeding, 'preset-sample-2'),
    },
    {
      id: 'builtin-organik',
      name: 'Petal Symmetry',
      description: '6-fold kaleidoscopic breeding between 5-Point Star and Circle with gradient fill.',
      createdAt: 1700000003000,
      isBuiltIn: true,
      breeding: p3Breeding,
      style: {
        fillType: 'gradient',
        fillColor: '#059669',
        gradientColor2: '#0D9488',
        gradientAngle: 120,
        strokeColor: '#064E3B',
        strokeWidth: 0,
        opacity: 1,
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: ['#059669', '#0D9488', '#10B981', '#047857'],
      sampleShape: breedShapes(star5, circle, p3Breeding, 'preset-sample-3'),
    },
    {
      id: 'builtin-garis',
      name: 'Technical Linework',
      description: 'Pure outline geometry crossing Cross × Triangle for wireframe UI symbols.',
      createdAt: 1700000004000,
      isBuiltIn: true,
      breeding: p4Breeding,
      style: {
        fillType: 'none',
        fillColor: '#D97706',
        gradientColor2: '#F59E0B',
        gradientAngle: 45,
        strokeColor: '#D97706',
        strokeWidth: 3.5,
        opacity: 1,
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: ['#D97706', '#EA580C', '#B45309', '#92400E'],
      sampleShape: breedShapes(cross, triangle, p4Breeding, 'preset-sample-4'),
    },
  ];
}

export function loadUserPresets(): StudioPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: StudioPreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAppearanceSettings(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : DEFAULT_APPEARANCE.theme,
      accentColor: typeof parsed.accentColor === 'string' ? parsed.accentColor : DEFAULT_APPEARANCE.accentColor,
      layout:
        parsed.layout === 'standard' || parsed.layout === 'swapped' || parsed.layout === 'focus'
          ? parsed.layout
          : DEFAULT_APPEARANCE.layout,
      gridPattern:
        parsed.gridPattern === 'dots' || parsed.gridPattern === 'grid' || parsed.gridPattern === 'plain'
          ? parsed.gridPattern
          : DEFAULT_APPEARANCE.gridPattern,
      density:
        parsed.density === 'comfortable' || parsed.density === 'compact'
          ? parsed.density
          : DEFAULT_APPEARANCE.density,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearanceSettings(settings: AppearanceSettings): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(37, 99, 235, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1D4ED8';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
