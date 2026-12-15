import type { AppearanceSettings, StudioPreset } from '../types/studio';
import { breedShapes, createPrimitiveShape } from './geometryEngine';
import { STUDIO_PALETTES } from './mathCompositionEngine';

const PRESETS_KEY = 'shapex_presets_v1';
const APPEARANCE_KEY = 'shapex_appearance_v1';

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
  const petal = createPrimitiveShape('petal');
  const sparkle = createPrimitiveShape('sparkle');

  const bauhausPal = STUDIO_PALETTES[0].colors;
  const nordicPal = STUDIO_PALETTES[1].colors;
  const swissPal = STUDIO_PALETTES[2].colors;
  const botanicalPal = STUDIO_PALETTES[3].colors;

  const pBauhaus = {
    mode: 'bauhaus' as const,
    ratio: 48,
    rotationB: 0,
    smoothing: 20,
    symmetryFolds: 0,
    innerScale: 48,
    mathOrder: 6,
    mathVariant: 1,
  };

  const pRosette = {
    mode: 'rosette' as const,
    ratio: 52,
    rotationB: 15,
    smoothing: 70,
    symmetryFolds: 0,
    innerScale: 46,
    mathOrder: 8,
    mathVariant: 0,
  };

  const pTruchet = {
    mode: 'truchet' as const,
    ratio: 45,
    rotationB: 0,
    smoothing: 55,
    symmetryFolds: 0,
    innerScale: 42,
    mathOrder: 6,
    mathVariant: 0,
  };

  const pSuper = {
    mode: 'superformula' as const,
    ratio: 54,
    rotationB: 30,
    smoothing: 68,
    symmetryFolds: 0,
    innerScale: 52,
    mathOrder: 6,
    mathVariant: 0,
  };

  const p1Breeding = {
    mode: 'morph' as const,
    ratio: 48,
    rotationB: 30,
    smoothing: 58,
    symmetryFolds: 0,
    innerScale: 45,
    mathOrder: 6,
    mathVariant: 0,
  };

  const p2Breeding = {
    mode: 'cutout' as const,
    ratio: 35,
    rotationB: 45,
    smoothing: 14,
    symmetryFolds: 0,
    innerScale: 48,
    mathOrder: 6,
    mathVariant: 0,
  };

  const p3Breeding = {
    mode: 'symmetry' as const,
    ratio: 52,
    rotationB: 60,
    smoothing: 72,
    symmetryFolds: 6,
    innerScale: 44,
    mathOrder: 6,
    mathVariant: 0,
  };

  const p4Breeding = {
    mode: 'vortex' as const,
    ratio: 44,
    rotationB: 20,
    smoothing: 15,
    symmetryFolds: 0,
    innerScale: 45,
    mathOrder: 7,
    mathVariant: 0,
  };

  return [
    {
      id: 'builtin-bauhaus-quilt',
      name: 'Bauhaus Pop Quilt',
      description: 'Diagonal 2×2 modular color-block quilt crossing Circle × Triangle.',
      createdAt: 1700000008000,
      isBuiltIn: true,
      breeding: pBauhaus,
      style: {
        fillType: 'solid',
        fillColor: bauhausPal[0],
        gradientColor2: bauhausPal[1],
        gradientAngle: 135,
        strokeColor: '#0F172A',
        strokeWidth: 0,
        opacity: 1,
        multiColor: true,
        palette: [...bauhausPal],
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: [...bauhausPal],
      sampleShape: breedShapes(circle, triangle, pBauhaus, 'preset-sample-bauhaus'),
    },
    {
      id: 'builtin-botanical-rosette',
      name: 'Botanical Rosette',
      description: '8-petal radial blossom with layered contrasting core from Petal × Circle.',
      createdAt: 1700000007000,
      isBuiltIn: true,
      breeding: pRosette,
      style: {
        fillType: 'solid',
        fillColor: botanicalPal[0],
        gradientColor2: botanicalPal[2],
        gradientAngle: 120,
        strokeColor: '#0F172A',
        strokeWidth: 0,
        opacity: 1,
        multiColor: true,
        palette: [...botanicalPal],
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: [...botanicalPal],
      sampleShape: breedShapes(petal, circle, pRosette, 'preset-sample-rosette'),
    },
    {
      id: 'builtin-truchet-arcs',
      name: 'Truchet Arc Tile',
      description: 'Symmetric 4-corner quarter-arc lattice framing a central Sparkle emblem.',
      createdAt: 1700000006000,
      isBuiltIn: true,
      breeding: pTruchet,
      style: {
        fillType: 'solid',
        fillColor: swissPal[2],
        gradientColor2: swissPal[1],
        gradientAngle: 90,
        strokeColor: '#18181B',
        strokeWidth: 0,
        opacity: 1,
        multiColor: true,
        palette: [...swissPal],
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: [...swissPal],
      sampleShape: breedShapes(circle, sparkle, pTruchet, 'preset-sample-truchet'),
    },
    {
      id: 'builtin-superformula',
      name: 'Gielis Superformula',
      description: 'Parametric superformula blossom modulated by 5-Point Star × Circle.',
      createdAt: 1700000005000,
      isBuiltIn: true,
      breeding: pSuper,
      style: {
        fillType: 'solid',
        fillColor: nordicPal[0],
        gradientColor2: nordicPal[3],
        gradientAngle: 135,
        strokeColor: '#0F172A',
        strokeWidth: 0,
        opacity: 1,
        multiColor: true,
        palette: [...nordicPal],
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: [...nordicPal],
      sampleShape: breedShapes(star5, circle, pSuper, 'preset-sample-super'),
    },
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
      id: 'builtin-vortex',
      name: 'Kinetic Vortex Spiral',
      description: 'Recursive twisted wireframe tunnel generated from Cross × Triangle.',
      createdAt: 1700000004000,
      isBuiltIn: true,
      breeding: p4Breeding,
      style: {
        fillType: 'solid',
        fillColor: '#1D5BD6',
        gradientColor2: '#F4C414',
        gradientAngle: 45,
        strokeColor: '#1D5BD6',
        strokeWidth: 0,
        opacity: 1,
        multiColor: true,
        palette: [...bauhausPal],
      },
      artboardSize: 120,
      artboardBg: 'transparent',
      palette: [...bauhausPal],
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
