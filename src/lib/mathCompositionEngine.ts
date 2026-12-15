import type {
  BreedMode,
  BreedingParams,
  ElementStyle,
  GridMapConfig,
  ShapeDNA,
  ShapeModifiers,
  ShapePartPoint,
  ShapePartSpec,
} from '../types/studio';
import { applyGridConstraintToPoints, shadeHexColor, type Point2D } from './gridAnd3DEngine';

export const MAX_PALETTE_COLORS = 5;

export interface PalettePreset {
  id: string;
  label: string;
  colors: string[];
}

export const STUDIO_PALETTES: PalettePreset[] = [
  {
    id: 'bauhaus-pop',
    label: 'Bauhaus Pop',
    colors: ['#1D5BD6', '#F4C414', '#E52A22', '#F471B5', '#15803D'],
  },
  {
    id: 'nordic-folk',
    label: 'Nordic Folk',
    colors: ['#2563EB', '#E11D48', '#F59E0B', '#F472B6', '#059669'],
  },
  {
    id: 'swiss-ink',
    label: 'Swiss Primary',
    colors: ['#18181B', '#E52A22', '#1D5BD6', '#F4C414', '#A1A1AA'],
  },
  {
    id: 'botanical',
    label: 'Botanical',
    colors: ['#15803D', '#E52A22', '#F472B6', '#FACC15', '#2563EB'],
  },
  {
    id: 'blush-pop',
    label: 'Blush Studio',
    colors: ['#EC4899', '#F9A8D4', '#FACC15', '#2563EB', '#16A34A'],
  },
  {
    id: 'warm-poster',
    label: 'Warm Poster',
    colors: ['#EA580C', '#DC2626', '#FACC15', '#1D4ED8', '#0D9488'],
  },
];

export const DEFAULT_MULTI_PALETTE = STUDIO_PALETTES[0].colors;

export const ALGORITHMIC_MODES: BreedMode[] = [
  'bauhaus',
  'rosette',
  'truchet',
  'superformula',
  'spirograph',
  'vortex',
  'phyllotaxis',
  'stripes',
  'totem',
  'lissajous',
];

export function isAlgorithmicMode(mode: BreedMode): boolean {
  return ALGORITHMIC_MODES.includes(mode);
}

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // 137.507764°

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashShapeParams(parentA: ShapeDNA, parentB: ShapeDNA, params: BreedingParams): number {
  let h = (params.mathSeed ?? 1337) >>> 0;
  h = Math.imul(h ^ ((params.mathVariant + 1) * 2654435761), 2246822519) >>> 0;
  h = Math.imul(h ^ ((params.mathOrder + 7) * 3266489917), 668265263) >>> 0;
  // Incorporate parent silhouette DNA lightly so crossing different parents yields distinct matrices
  const sA = Math.round((parentA.radii[0] ?? 0.9) * 1000 + (parentA.radii[30] ?? 0.9) * 500);
  const sB = Math.round((parentB.radii[15] ?? 0.9) * 1000 + (parentB.radii[45] ?? 0.9) * 500);
  h = (h ^ (sA * 374761393) ^ (sB * 668265263)) >>> 0;
  return h || 1;
}

function samplePolar(radii: number[], theta: number): number {
  const n = radii.length;
  if (n === 0) return 0.9;
  const norm = (((theta % TAU) + TAU) % TAU) / TAU;
  const raw = norm * n;
  const i0 = Math.floor(raw) % n;
  const i1 = (i0 + 1) % n;
  const frac = raw - Math.floor(raw);
  return radii[i0] * (1 - frac) + radii[i1] * frac;
}

function makeCirclePts(
  cx: number,
  cy: number,
  rx: number,
  ry = rx,
  segments = 36
): ShapePartPoint[] {
  const pts: ShapePartPoint[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

function makeRectPts(x0: number, y0: number, x1: number, y1: number): ShapePartPoint[] {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

function makeRegularPolyPts(
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rotRad = -Math.PI / 2
): ShapePartPoint[] {
  const pts: ShapePartPoint[] = [];
  const s = clamp(Math.round(sides), 3, 12);
  for (let i = 0; i < s; i++) {
    const a = rotRad + (i / s) * TAU;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function makeArcWedgePts(
  cx: number,
  cy: number,
  r: number,
  startRad: number,
  endRad: number,
  steps = 20
): ShapePartPoint[] {
  const pts: ShapePartPoint[] = [{ x: cx, y: cy }];
  for (let i = 0; i <= steps; i++) {
    const a = startRad + (i / steps) * (endRad - startRad);
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function makeArcRibbonPts(
  cx: number,
  cy: number,
  r: number,
  startRad: number,
  endRad: number,
  steps = 24
): ShapePartPoint[] {
  const pts: ShapePartPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = startRad + (i / steps) * (endRad - startRad);
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function makeParentPolyPts(
  radii: number[],
  cx: number,
  cy: number,
  scaleX: number,
  scaleY = scaleX,
  rotRad = 0,
  samples = 48
): ShapePartPoint[] {
  const pts: ShapePartPoint[] = [];
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * TAU;
    const r = samplePolar(radii, theta);
    const lx = Math.cos(theta) * r * scaleX;
    const ly = Math.sin(theta) * r * scaleY;
    pts.push({
      x: cx + lx * cosR - ly * sinR,
      y: cy + lx * sinR + ly * cosR,
    });
  }
  return pts;
}

function makePetalPts(
  cx: number,
  cy: number,
  length: number,
  width: number,
  angleRad: number,
  curved = 0
): ShapePartPoint[] {
  const steps = 24;
  const pts: ShapePartPoint[] = [];
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * TAU;
    const u = (1 - Math.cos(t)) * 0.5;
    const v = Math.sin(t) * Math.pow(Math.sin(t / 2), 0.45);
    const lx = u * length;
    const ly = v * width + curved * u * u * width;
    pts.push({
      x: cx + lx * cosA - ly * sinA,
      y: cy + lx * sinA + ly * cosA,
    });
  }
  return pts;
}

function makeVesicaPts(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  bulge = 0.42
): ShapePartPoint[] {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const nx = -dy * bulge;
  const ny = dx * bulge;
  const steps = 12;
  const pts: ShapePartPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * x0 + 2 * u * t * (mx + nx) + t * t * x1,
      y: u * u * y0 + 2 * u * t * (my + ny) + t * t * y1,
    });
  }
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * x1 + 2 * u * t * (mx - nx) + t * t * x0,
      y: u * u * y1 + 2 * u * t * (my - ny) + t * t * y0,
    });
  }
  return pts;
}

function rotatePts(pts: ShapePartPoint[], angleRad: number): ShapePartPoint[] {
  if (Math.abs(angleRad) < 1e-4) return pts;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return pts.map((p) => ({
    x: p.x * c - p.y * s,
    y: p.x * s + p.y * c,
  }));
}

function mirrorPtsX(pts: ShapePartPoint[]): ShapePartPoint[] {
  return pts.map((p) => ({ x: -p.x, y: p.y }));
}

function mirrorPtsY(pts: ShapePartPoint[]): ShapePartPoint[] {
  return pts.map((p) => ({ x: p.x, y: -p.y }));
}

function computeEnvelopeRadiiFromParts(parts: ShapePartSpec[], fallback: number[]): number[] {
  const n = fallback.length || 120;
  const bins = new Array<number>(n).fill(0);
  let hasPoints = false;

  for (const part of parts) {
    for (const pt of part.points) {
      const r = Math.hypot(pt.x, pt.y);
      if (r < 0.05) continue;
      hasPoints = true;
      const a = (((Math.atan2(pt.y, pt.x) % TAU) + TAU) % TAU) / TAU;
      const idx = Math.floor(a * n) % n;
      for (let d = -2; d <= 2; d++) {
        const k = (idx + d + n) % n;
        const w = d === 0 ? 1 : Math.abs(d) === 1 ? 0.94 : 0.85;
        if (r * w > bins[k]) bins[k] = r * w;
      }
    }
  }

  if (!hasPoints) return fallback;

  let maxVal = 0.01;
  for (let i = 0; i < n; i++) {
    if (bins[i] < 0.15) bins[i] = fallback[i] * 0.7;
    if (bins[i] > maxVal) maxVal = bins[i];
  }
  const scale = 0.94 / maxVal;
  return bins.map((v) => Number(clamp(v * scale, 0.16, 0.96).toFixed(4)));
}

/**
 * Helper: emits a single modular Truchet or Bauhaus cell primitive in [x0..x0+cell, y0..y0+cell]
 */
function emitTruchetCellTile(
  parts: ShapePartSpec[],
  tileKind: number,
  orient: number,
  x0: number,
  y0: number,
  cell: number,
  slotA: number,
  slotB: number,
  bands: number,
  parentRadii: number[],
  smooth: number
): void {
  const x1 = x0 + cell;
  const y1 = y0 + cell;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const sw = clamp((cell * 0.18) / Math.sqrt(bands), 0.035, 0.14);

  switch (tileKind % 9) {
    case 0: {
      // Classic Truchet opposing quarter-circle arcs (diagonal / or \)
      const flip = orient % 2 === 1;
      for (let b = 0; b < bands; b++) {
        const r = cell * (bands === 1 ? 0.5 : 0.34 + (b / Math.max(1, bands - 1)) * 0.32);
        if (!flip) {
          parts.push({
            points: makeArcRibbonPts(x0, y0, r, 0, Math.PI / 2, 16),
            closed: false,
            smoothing: 65,
            colorSlot: (slotA + b) % 5,
            renderMode: 'stroke',
            strokeRatio: sw,
          });
          parts.push({
            points: makeArcRibbonPts(x1, y1, r, Math.PI, (3 * Math.PI) / 2, 16),
            closed: false,
            smoothing: 65,
            colorSlot: (slotB + b) % 5,
            renderMode: 'stroke',
            strokeRatio: sw,
          });
        } else {
          parts.push({
            points: makeArcRibbonPts(x1, y0, r, Math.PI / 2, Math.PI, 16),
            closed: false,
            smoothing: 65,
            colorSlot: (slotA + b) % 5,
            renderMode: 'stroke',
            strokeRatio: sw,
          });
          parts.push({
            points: makeArcRibbonPts(x0, y1, r, (3 * Math.PI) / 2, TAU, 16),
            closed: false,
            smoothing: 65,
            colorSlot: (slotB + b) % 5,
            renderMode: 'stroke',
            strokeRatio: sw,
          });
        }
      }
      break;
    }
    case 1: {
      // Filled quarter-circle fan from one of 4 cell corners
      const cornerIdx = orient % 4;
      const cfg = [
        { cx: x0, cy: y0, a0: 0, a1: Math.PI / 2 },
        { cx: x1, cy: y0, a0: Math.PI / 2, a1: Math.PI },
        { cx: x1, cy: y1, a0: Math.PI, a1: (3 * Math.PI) / 2 },
        { cx: x0, cy: y1, a0: (3 * Math.PI) / 2, a1: TAU },
      ][cornerIdx];
      parts.push({
        points: makeArcWedgePts(cfg.cx, cfg.cy, cell, cfg.a0, cfg.a1, 18),
        closed: true,
        smoothing: 15,
        colorSlot: slotA,
        renderMode: 'fill',
      });
      if (bands >= 2) {
        parts.push({
          points: makeArcWedgePts(cfg.cx, cfg.cy, cell * 0.52, cfg.a0, cfg.a1, 14),
          closed: true,
          smoothing: 15,
          colorSlot: slotB,
          renderMode: 'fill',
        });
      }
      break;
    }
    case 2: {
      // Diagonal Vesica Leaf (pointing / or \)
      const flip = orient % 2 === 1;
      const pts = flip
        ? makeVesicaPts(x1, y0, x0, y1, 0.44)
        : makeVesicaPts(x0, y0, x1, y1, 0.44);
      parts.push({
        points: pts,
        closed: true,
        smoothing: 55,
        colorSlot: slotA,
        renderMode: 'fill',
      });
      if (bands >= 2) {
        const inner = flip
          ? makeVesicaPts(x1 - cell * 0.2, y0 + cell * 0.2, x0 + cell * 0.2, y1 - cell * 0.2, 0.42)
          : makeVesicaPts(x0 + cell * 0.2, y0 + cell * 0.2, x1 - cell * 0.2, y1 - cell * 0.2, 0.42);
        parts.push({
          points: inner,
          closed: true,
          smoothing: 55,
          colorSlot: slotB,
          renderMode: 'fill',
        });
      }
      break;
    }
    case 3: {
      // Crisp 45° Diagonal Half-Cell Triangle (4 orientations)
      const tris = [
        [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }],
        [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }],
        [{ x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
        [{ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
      ];
      parts.push({
        points: tris[orient % 4],
        closed: true,
        smoothing: 0,
        colorSlot: slotA,
        renderMode: 'fill',
      });
      break;
    }
    case 4: {
      // Semicircle Arch Dome attached to one of 4 cell edges
      const edgeIdx = orient % 4;
      const arches = [
        { cx: mx, cy: y1, a0: Math.PI, a1: TAU },
        { cx: mx, cy: y0, a0: 0, a1: Math.PI },
        { cx: x1, cy: my, a0: Math.PI / 2, a1: (3 * Math.PI) / 2 },
        { cx: x0, cy: my, a0: -Math.PI / 2, a1: Math.PI / 2 },
      ][edgeIdx];
      parts.push({
        points: makeArcWedgePts(arches.cx, arches.cy, cell * 0.5, arches.a0, arches.a1, 16),
        closed: true,
        smoothing: 20,
        colorSlot: slotA,
        renderMode: 'fill',
      });
      break;
    }
    case 5: {
      // Half-cell horizontal or vertical split block + contrasting dot
      const horiz = orient % 2 === 0;
      parts.push({
        points: horiz ? makeRectPts(x0, y0, x1, my) : makeRectPts(x0, y0, mx, y1),
        closed: true,
        smoothing: 0,
        colorSlot: slotA,
        renderMode: 'fill',
      });
      parts.push({
        points: makeCirclePts(
          horiz ? mx : mx + cell * 0.25,
          horiz ? my + cell * 0.25 : my,
          cell * 0.18,
          cell * 0.18,
          18
        ),
        closed: true,
        smoothing: 70,
        colorSlot: slotB,
        renderMode: 'fill',
      });
      break;
    }
    case 6: {
      // Concentric corner arc stroke + corner dot
      const cornerIdx = orient % 4;
      const cfg = [
        { cx: x0, cy: y0, a0: 0, a1: Math.PI / 2, dx: x1 - cell * 0.22, dy: y1 - cell * 0.22 },
        { cx: x1, cy: y0, a0: Math.PI / 2, a1: Math.PI, dx: x0 + cell * 0.22, dy: y1 - cell * 0.22 },
        { cx: x1, cy: y1, a0: Math.PI, a1: (3 * Math.PI) / 2, dx: x0 + cell * 0.22, dy: y0 + cell * 0.22 },
        { cx: x0, cy: y1, a0: (3 * Math.PI) / 2, a1: TAU, dx: x1 - cell * 0.22, dy: y0 + cell * 0.22 },
      ][cornerIdx];
      for (let b = 0; b < Math.max(2, bands); b++) {
        const r = cell * (0.36 + (b / Math.max(1, bands)) * 0.52);
        parts.push({
          points: makeArcRibbonPts(cfg.cx, cfg.cy, r, cfg.a0, cfg.a1, 16),
          closed: false,
          smoothing: 60,
          colorSlot: (slotA + b) % 5,
          renderMode: 'stroke',
          strokeRatio: sw,
        });
      }
      parts.push({
        points: makeCirclePts(cfg.dx, cfg.dy, cell * 0.14, cell * 0.14, 14),
        closed: true,
        smoothing: 70,
        colorSlot: slotB,
        renderMode: 'fill',
      });
      break;
    }
    case 7: {
      // Parent-shaped medallion inlay inside cell
      parts.push({
        points: makeParentPolyPts(
          parentRadii,
          mx,
          my,
          cell * 0.44,
          cell * 0.44,
          orient * (Math.PI / 4),
          24
        ),
        closed: true,
        smoothing: smooth * 0.4,
        colorSlot: slotA,
        renderMode: 'fill',
      });
      break;
    }
    default: {
      // Bowtie / opposing corner quarter-circles
      const flip = orient % 2 === 1;
      if (!flip) {
        parts.push({
          points: makeArcWedgePts(x0, y0, cell * 0.5, 0, Math.PI / 2, 14),
          closed: true,
          smoothing: 15,
          colorSlot: slotA,
          renderMode: 'fill',
        });
        parts.push({
          points: makeArcWedgePts(x1, y1, cell * 0.5, Math.PI, (3 * Math.PI) / 2, 14),
          closed: true,
          smoothing: 15,
          colorSlot: slotB,
          renderMode: 'fill',
        });
      } else {
        parts.push({
          points: makeArcWedgePts(x1, y0, cell * 0.5, Math.PI / 2, Math.PI, 14),
          closed: true,
          smoothing: 15,
          colorSlot: slotA,
          renderMode: 'fill',
        });
        parts.push({
          points: makeArcWedgePts(x0, y1, cell * 0.5, (3 * Math.PI) / 2, TAU, 14),
          closed: true,
          smoothing: 15,
          colorSlot: slotB,
          renderMode: 'fill',
        });
      }
      break;
    }
  }
}

export interface MathCompositionResult {
  parts: ShapePartSpec[];
  radii: number[];
  algorithmTag: string;
}

/**
 * Generates mathematically grounded, combinatorially unique multi-part vector compositions
 * from Parent A × Parent B and live breeding parameters + deterministic `mathSeed`.
 * Every engine supports hundreds to thousands of structurally distinct topologies so batch sets
 * never repeat identical silhouettes.
 */
export function buildAlgorithmicComposition(
  parentA: ShapeDNA,
  parentB: ShapeDNA,
  params: BreedingParams
): MathCompositionResult {
  const t = clamp(params.ratio / 100, 0, 1);
  const rotRad = (params.rotationB * Math.PI) / 180;
  const order = clamp(Math.round(params.mathOrder || 6), 2, 12);
  const variant = ((Math.round(params.mathVariant || 0) % 6) + 6) % 6;
  const innerFrac = clamp(params.innerScale / 100, 0.2, 0.78);
  const smooth = clamp(params.smoothing, 0, 100);
  const hasSeed = params.mathSeed !== undefined;
  const rng = mulberry32(hashShapeParams(parentA, parentB, params));
  const parts: ShapePartSpec[] = [];

  const hybridRadii = parentA.radii.map((rA, i) => {
    const rB = samplePolar(parentB.radii, (i / parentA.radii.length) * TAU - rotRad);
    return Number(clamp(rA * (1 - t) + rB * t, 0.14, 0.96).toFixed(4));
  });

  switch (params.mode) {
    case 'bauhaus': {
      // Combinatorial Bauhaus Modular Quilt Engine:
      // Supports 2×2, 3×3, 4×4 procedural symmetric/asymmetric modular cell grids,
      // split medallions, and nested architectural windows.
      const sub = hasSeed ? Math.floor(rng() * 6) : variant % 6;

      if (sub === 0 && !hasSeed) {
        // Signature Split-Tile Medallion (default canvas opening state)
        const s = 0.9;
        parts.push({ points: makeRectPts(-s, -s, 0, s), closed: true, smoothing: 0, colorSlot: 1, renderMode: 'fill' });
        parts.push({ points: makeRectPts(0, -s, s, s), closed: true, smoothing: 0, colorSlot: 0, renderMode: 'fill' });
        const coreR = 0.56 + t * 0.2;
        parts.push({
          points: rotatePts(makeArcWedgePts(0, 0, coreR, Math.PI / 2, (3 * Math.PI) / 2, 24), rotRad * 0.25),
          closed: true,
          smoothing: 18,
          colorSlot: 0,
          renderMode: 'fill',
        });
        parts.push({
          points: rotatePts(makeArcWedgePts(0, 0, coreR, -Math.PI / 2, Math.PI / 2, 24), rotRad * 0.25),
          closed: true,
          smoothing: 18,
          colorSlot: 1,
          renderMode: 'fill',
        });
        if (innerFrac > 0.45) {
          parts.push({
            points: makeParentPolyPts(parentB.radii, 0, 0, coreR * 0.42, coreR * 0.42, rotRad, 32),
            closed: true,
            smoothing: smooth * 0.5,
            colorSlot: 2,
            renderMode: 'fill',
          });
        }
      } else if (sub === 0 || sub === 1 || sub === 2) {
        // Procedural Modular Bauhaus Grid (2×2, 3×3, or 4×4 with 9 cell block grammars)
        const gridChoices = order <= 4 ? [2, 3] : order <= 8 ? [2, 3, 4] : [3, 4];
        const gridN = gridChoices[Math.floor(rng() * gridChoices.length)];
        const symMode = Math.floor(rng() * 4); // 0: 4-way mirror, 1: horiz mirror, 2: 90° rot, 3: asymmetric Swiss
        const s = 0.88;
        const cell = (s * 2) / gridN;
        const halfN = Math.ceil(gridN / 2);

        const cellMatrix: { kind: number; orient: number; slotA: number; slotB: number; hasBg: boolean }[][] =
          Array.from({ length: gridN }, () =>
            Array.from({ length: gridN }, () => ({
              kind: Math.floor(rng() * 8),
              orient: Math.floor(rng() * 4),
              slotA: Math.floor(rng() * 5),
              slotB: Math.floor(rng() * 5),
              hasBg: rng() > 0.28,
            }))
          );

        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            let srcX = gx;
            let srcY = gy;
            let extraOrient = 0;
            if (symMode === 0) {
              srcX = gx < halfN ? gx : gridN - 1 - gx;
              srcY = gy < halfN ? gy : gridN - 1 - gy;
              extraOrient = (gx >= halfN ? 1 : 0) + (gy >= halfN ? 2 : 0);
            } else if (symMode === 1) {
              srcX = gx < halfN ? gx : gridN - 1 - gx;
              extraOrient = gx >= halfN ? 1 : 0;
            } else if (symMode === 2) {
              const qx = gx < halfN ? gx : gridN - 1 - gx;
              const qy = gy < halfN ? gy : gridN - 1 - gy;
              srcX = qx;
              srcY = qy;
              extraOrient = (gx >= halfN ? 1 : 0) + (gy >= halfN ? 1 : 0) * 2;
            }
            const spec = cellMatrix[srcY][srcX];
            const x0 = -s + gx * cell;
            const y0 = -s + gy * cell;
            const x1 = x0 + cell;
            const y1 = y0 + cell;
            const mx = (x0 + x1) / 2;
            const my = (y0 + y1) / 2;
            const ori = (spec.orient + extraOrient) % 4;
            const sA = spec.slotA;
            const sB = (spec.slotB === sA ? sA + 1 : spec.slotB) % 5;

            if (spec.hasBg) {
              parts.push({
                points: makeRectPts(x0, y0, x1, y1),
                closed: true,
                smoothing: 0,
                colorSlot: (sA + 2) % 5,
                renderMode: 'fill',
              });
            }

            switch (spec.kind) {
              case 0: {
                // Diagonal triangle split
                const tris = [
                  [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }],
                  [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }],
                  [{ x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
                  [{ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
                ];
                parts.push({ points: tris[ori], closed: true, smoothing: 0, colorSlot: sA, renderMode: 'fill' });
                break;
              }
              case 1: {
                // Quarter-circle wedge
                const cfgs = [
                  { cx: x0, cy: y0, a0: 0, a1: Math.PI / 2 },
                  { cx: x1, cy: y0, a0: Math.PI / 2, a1: Math.PI },
                  { cx: x1, cy: y1, a0: Math.PI, a1: (3 * Math.PI) / 2 },
                  { cx: x0, cy: y1, a0: (3 * Math.PI) / 2, a1: TAU },
                ][ori];
                parts.push({
                  points: makeArcWedgePts(cfgs.cx, cfgs.cy, cell, cfgs.a0, cfgs.a1, 16),
                  closed: true,
                  smoothing: 12,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                break;
              }
              case 2: {
                // Half-cell horizontal or vertical bar
                parts.push({
                  points: ori % 2 === 0 ? makeRectPts(x0, y0, x1, my) : makeRectPts(x0, y0, mx, y1),
                  closed: true,
                  smoothing: 0,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                break;
              }
              case 3: {
                // Semicircle arch dome
                const cfgs = [
                  { cx: mx, cy: y1, a0: Math.PI, a1: TAU },
                  { cx: mx, cy: y0, a0: 0, a1: Math.PI },
                  { cx: x1, cy: my, a0: Math.PI / 2, a1: (3 * Math.PI) / 2 },
                  { cx: x0, cy: my, a0: -Math.PI / 2, a1: Math.PI / 2 },
                ][ori];
                parts.push({
                  points: makeArcWedgePts(cfgs.cx, cfgs.cy, cell * 0.5, cfgs.a0, cfgs.a1, 16),
                  closed: true,
                  smoothing: 15,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                break;
              }
              case 4: {
                // Inset circle or concentric bullseye
                parts.push({
                  points: makeCirclePts(mx, my, cell * 0.42, cell * 0.42, 22),
                  closed: true,
                  smoothing: 70,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                if (ori >= 2) {
                  parts.push({
                    points: makeCirclePts(mx, my, cell * 0.2, cell * 0.2, 16),
                    closed: true,
                    smoothing: 70,
                    colorSlot: sB,
                    renderMode: 'fill',
                  });
                }
                break;
              }
              case 5: {
                // Parent A/B geometric inlay
                parts.push({
                  points: makeParentPolyPts(
                    ori % 2 === 0 ? parentA.radii : parentB.radii,
                    mx,
                    my,
                    cell * 0.42,
                    cell * 0.42,
                    rotRad + ori * (Math.PI / 4),
                    24
                  ),
                  closed: true,
                  smoothing: smooth * 0.4,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                break;
              }
              case 6: {
                // Diamond / Lozenge inscribed in cell
                parts.push({
                  points: [
                    { x: mx, y: y0 },
                    { x: x1, y: my },
                    { x: mx, y: y1 },
                    { x: x0, y: my },
                  ],
                  closed: true,
                  smoothing: 0,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                break;
              }
              default: {
                // Corner notch / L-bracket
                parts.push({
                  points: makeRectPts(x0, y0, mx, my),
                  closed: true,
                  smoothing: 0,
                  colorSlot: sA,
                  renderMode: 'fill',
                });
                parts.push({
                  points: makeRectPts(mx, my, x1, y1),
                  closed: true,
                  smoothing: 0,
                  colorSlot: sB,
                  renderMode: 'fill',
                });
                break;
              }
            }
          }
        }

        // Optional central anchor emblem for extra differentiation
        if (rng() > 0.58) {
          const coreR = 0.24 + rng() * 0.22;
          parts.push({
            points: makeParentPolyPts(
              rng() > 0.5 ? parentB.radii : parentA.radii,
              0,
              0,
              coreR,
              coreR,
              rotRad,
              32
            ),
            closed: true,
            smoothing: smooth * 0.45,
            colorSlot: Math.floor(rng() * 5),
            renderMode: 'fill',
          });
        }
      } else if (sub === 3) {
        // Faceted Envelope / Pinwheel Split Polygon (3..8 radial sectors inside Parent A)
        const s = 0.9;
        const sectors = clamp(Math.floor(rng() * 5) + 4, 4, 8);
        const outerPoly = makeRegularPolyPts(0, 0, s, sectors, rotRad + Math.PI / sectors);
        const centerShiftX = (rng() - 0.5) * 0.24;
        const centerShiftY = (rng() - 0.5) * 0.24;
        const hub = { x: centerShiftX, y: centerShiftY };
        for (let i = 0; i < sectors; i++) {
          const p0 = outerPoly[i];
          const p1 = outerPoly[(i + 1) % sectors];
          parts.push({
            points: [p0, p1, hub],
            closed: true,
            smoothing: 0,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, hub.x, hub.y, 0.26 + rng() * 0.22, 0.26 + rng() * 0.22, rotRad, 32),
          closed: true,
          smoothing: smooth * 0.45,
          colorSlot: (sectors + 2) % 5,
          renderMode: 'fill',
        });
      } else if (sub === 4) {
        // Architectural Split-Window Medallion with Asymmetric Strips
        const s = 0.88;
        const splitPos = -0.35 + rng() * 0.7;
        const vertical = rng() > 0.5;
        if (vertical) {
          parts.push({ points: makeRectPts(-s, -s, splitPos, s), closed: true, smoothing: 0, colorSlot: 0, renderMode: 'fill' });
          parts.push({ points: makeRectPts(splitPos, -s, s, s), closed: true, smoothing: 0, colorSlot: 1, renderMode: 'fill' });
        } else {
          parts.push({ points: makeRectPts(-s, -s, s, splitPos), closed: true, smoothing: 0, colorSlot: 0, renderMode: 'fill' });
          parts.push({ points: makeRectPts(-s, splitPos, s, s), closed: true, smoothing: 0, colorSlot: 1, renderMode: 'fill' });
        }
        const coreR = 0.46 + rng() * 0.28;
        const holeR = coreR * (0.35 + rng() * 0.3);
        parts.push({
          points: makeParentPolyPts(parentA.radii, 0, 0, coreR, coreR, rotRad, 40),
          holePoints: rng() > 0.4 ? makeParentPolyPts(parentB.radii, 0, 0, holeR, holeR, -rotRad, 32).reverse() : undefined,
          closed: true,
          smoothing: smooth * 0.5,
          colorSlot: 2,
          renderMode: 'fill',
        });
        if (rng() > 0.45) {
          parts.push({
            points: makeCirclePts(vertical ? splitPos : 0, vertical ? 0 : splitPos, holeR * 0.65, holeR * 0.65, 24),
            closed: true,
            smoothing: 70,
            colorSlot: 3,
            renderMode: 'fill',
          });
        }
      } else {
        // 4-Lobe Negative-Space Star Window with Seeded Frame & Corner Lobes
        const s = 0.88;
        const frameMode = Math.floor(rng() * 3);
        parts.push({
          points:
            frameMode === 0
              ? makeRectPts(-s, -s, s, s)
              : frameMode === 1
              ? makeCirclePts(0, 0, s, s, 40)
              : makeRegularPolyPts(0, 0, s * 1.04, 6 + Math.floor(rng() * 3), rotRad),
          closed: true,
          smoothing: frameMode === 1 ? 75 : 0,
          colorSlot: 2,
          renderMode: 'fill',
        });
        const lobeCount = 3 + Math.floor(rng() * 4); // 3..6
        const orbit = 0.36 + rng() * 0.22;
        const lobeR = clamp(0.68 / Math.sqrt(lobeCount), 0.24, 0.46);
        for (let i = 0; i < lobeCount; i++) {
          const a = (i / lobeCount) * TAU + Math.PI / 4 + rotRad * 0.3;
          parts.push({
            points: makeParentPolyPts(
              parentA.radii,
              Math.cos(a) * orbit,
              Math.sin(a) * orbit,
              lobeR,
              lobeR,
              a,
              28
            ),
            closed: true,
            smoothing: 55,
            colorSlot: i % 2 === 0 ? 1 : 0,
            renderMode: 'fill',
          });
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.22 + rng() * 0.16, 0.22 + rng() * 0.16, rotRad, 28),
          closed: true,
          smoothing: 20,
          colorSlot: 3,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Bauhaus Quilt',
      };
    }

    case 'rosette': {
      // Combinatorial Radial Rosette Engine
      const petals = hasSeed
        ? clamp(Math.round(order + (rng() - 0.5) * 6), 3, 14)
        : clamp(order, 3, 12);
      const sub = hasSeed ? Math.floor(rng() * 6) : variant % 5;
      const dualTier = hasSeed ? rng() > 0.35 : true;
      const coreType = Math.floor(rng() * 4);
      const phaseOffset = rotRad + (hasSeed ? rng() * Math.PI : 0);

      if (sub === 0) {
        // Multi-Color Layered Blossom
        const orbitR = 0.36 + rng() * 0.24;
        const petalR = clamp((TAU * orbitR) / (petals * (1.35 + rng() * 0.65)), 0.14, 0.44);
        const aspect = 0.65 + rng() * 0.6;
        for (let i = 0; i < petals; i++) {
          const a = (i / petals) * TAU + phaseOffset;
          parts.push({
            points: makeParentPolyPts(
              parentA.radii,
              Math.cos(a) * orbitR,
              Math.sin(a) * orbitR,
              petalR,
              petalR * aspect,
              a,
              28
            ),
            closed: true,
            smoothing: 65,
            colorSlot: i % 4,
            renderMode: 'fill',
          });
        }
        if (dualTier) {
          const innerPetals = Math.max(3, Math.round(petals / 2));
          for (let i = 0; i < innerPetals; i++) {
            const a = ((i + 0.5) / innerPetals) * TAU + phaseOffset;
            parts.push({
              points: makeParentPolyPts(
                parentB.radii,
                Math.cos(a) * orbitR * 0.58,
                Math.sin(a) * orbitR * 0.58,
                petalR * 0.58,
                petalR * 0.58,
                a,
                22
              ),
              closed: true,
              smoothing: 55,
              colorSlot: (i + 2) % 5,
              renderMode: 'fill',
            });
          }
        }
      } else if (sub === 1) {
        // Curved Pinwheel Blades with Variable Sweep & Cutout Core
        const blades = clamp(petals, 3, 12);
        const sweep = (rng() > 0.5 ? 1 : -1) * (0.2 + rng() * 0.75);
        const bladeW = clamp((0.68 + rng() * 0.48) / Math.sqrt(blades), 0.14, 0.42);
        const bladeLen = 0.76 + rng() * 0.18;
        for (let i = 0; i < blades; i++) {
          const a = (i / blades) * TAU + phaseOffset;
          parts.push({
            points: makePetalPts(0, 0, bladeLen, bladeW, a, sweep),
            closed: true,
            smoothing: 75,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
      } else if (sub === 2) {
        // Radiating Botanical / Starburst Rays
        const rays = clamp(Math.max(5, petals), 5, 14);
        const rayW = clamp((0.45 + rng() * 0.35) / rays + 0.04, 0.06, 0.22);
        const startR = 0.08 + rng() * 0.2;
        const altLen = rng() > 0.4;
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * TAU + phaseOffset;
          const len = altLen && i % 2 === 1 ? 0.58 + rng() * 0.14 : 0.78 + rng() * 0.14;
          parts.push({
            points: makePetalPts(Math.cos(a) * startR, Math.sin(a) * startR, len, rayW, a, 0),
            closed: true,
            smoothing: 70,
            colorSlot: i % 3,
            renderMode: 'fill',
          });
        }
      } else if (sub === 3) {
        // Interleaved Double-Tier Vesica Star-Flower
        const count = clamp(petals, 3, 12);
        const bulge1 = 0.2 + rng() * 0.34;
        const bulge2 = 0.18 + rng() * 0.28;
        const innerR = 0.5 + rng() * 0.28;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + phaseOffset;
          parts.push({
            points: makeVesicaPts(0, 0, Math.cos(a) * 0.94, Math.sin(a) * 0.94, bulge1),
            closed: true,
            smoothing: 35,
            colorSlot: i % 2 === 0 ? 0 : 3,
            renderMode: 'fill',
          });
        }
        for (let i = 0; i < count; i++) {
          const a = ((i + 0.5) / count) * TAU + phaseOffset;
          parts.push({
            points: makeVesicaPts(0, 0, Math.cos(a) * innerR, Math.sin(a) * innerR, bulge2),
            closed: true,
            smoothing: 35,
            colorSlot: 1,
            renderMode: 'fill',
          });
        }
      } else if (sub === 4) {
        // Faceted Origami Fan Ring (Crisp Triangular Wedges)
        const wedges = clamp(petals, 4, 12);
        const innerR = 0.18 + rng() * 0.28;
        const outerR = 0.92;
        const tilt = (rng() - 0.5) * 0.38;
        for (let i = 0; i < wedges; i++) {
          const a0 = (i / wedges) * TAU + phaseOffset;
          const a1 = ((i + 0.82) / wedges) * TAU + phaseOffset;
          const aMid = (a0 + a1) / 2 + tilt;
          parts.push({
            points: [
              { x: Math.cos(a0) * innerR, y: Math.sin(a0) * innerR },
              { x: Math.cos(aMid) * outerR, y: Math.sin(aMid) * outerR },
              { x: Math.cos(a1) * innerR, y: Math.sin(a1) * innerR },
            ],
            closed: true,
            smoothing: 0,
            colorSlot: i % 4,
            renderMode: 'fill',
          });
        }
      } else {
        // Orbital Ring of Hollow Medallions
        const count = clamp(Math.min(8, Math.max(3, petals)), 3, 8);
        const orbit = 0.42 + rng() * 0.16;
        const lobeR = clamp(0.68 / Math.sqrt(count), 0.22, 0.44);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + phaseOffset;
          const cx = Math.cos(a) * orbit;
          const cy = Math.sin(a) * orbit;
          parts.push({
            points: makeParentPolyPts(parentA.radii, cx, cy, lobeR, lobeR, a, 28),
            holePoints:
              rng() > 0.35
                ? makeCirclePts(cx, cy, lobeR * 0.44, lobeR * 0.44, 18).reverse()
                : undefined,
            closed: true,
            smoothing: 60,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
      }

      // Varied core centerpiece
      if (coreType === 0) {
        parts.push({
          points: makeCirclePts(0, 0, innerFrac * 0.62, innerFrac * 0.62, 28),
          closed: true,
          smoothing: 75,
          colorSlot: 1,
          renderMode: 'fill',
        });
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, innerFrac * 0.36, innerFrac * 0.36, rotRad, 28),
          closed: true,
          smoothing: smooth * 0.5,
          colorSlot: 2,
          renderMode: 'fill',
        });
      } else if (coreType === 1) {
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, innerFrac * 0.52, innerFrac * 0.52, rotRad, 32),
          holePoints: makeCirclePts(0, 0, innerFrac * 0.24, innerFrac * 0.24, 20).reverse(),
          closed: true,
          smoothing: 45,
          colorSlot: 4,
          renderMode: 'fill',
        });
      } else if (coreType === 2) {
        parts.push({
          points: makeRegularPolyPts(0, 0, innerFrac * 0.48, clamp(petals, 3, 8), phaseOffset),
          closed: true,
          smoothing: 0,
          colorSlot: 2,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Radial Rosette',
      };
    }

    case 'truchet': {
      // Combinatorial Truchet Engine:
      // Generates thousands of 100% distinct symmetric Truchet glyphs across 6 structural families!
      const family = hasSeed ? Math.floor(rng() * 6) : variant % 6;

      if (family === 0) {
        // Family 0: Procedural Symmetric N×N Truchet Tile Matrix (thousands of unique balanced tiles!)
        const gridN = hasSeed
          ? [2, 3, 4][Math.floor(rng() * 3)]
          : clamp(Math.round(order / 3) + 1, 2, 4);
        const symType = Math.floor(rng() * 3); // 0: 4-way mirror, 1: 90° rotational, 2: diagonal mirror
        const bands = 1 + Math.floor(rng() * 3); // 1..3 concentric arc bands
        const s = 0.88;
        const cell = (s * 2) / gridN;
        const halfN = Math.ceil(gridN / 2);

        // Choose a focused 2–3 tile grammar subset per glyph so every tile looks cohesive & editorial
        const grammarPool = [
          Math.floor(rng() * 9),
          Math.floor(rng() * 9),
          Math.floor(rng() * 9),
        ];

        const baseGrid: { kind: number; orient: number; slotA: number; slotB: number; skip: boolean }[][] =
          Array.from({ length: halfN }, () =>
            Array.from({ length: halfN }, () => ({
              kind: grammarPool[Math.floor(rng() * grammarPool.length)],
              orient: Math.floor(rng() * 4),
              slotA: Math.floor(rng() * 5),
              slotB: Math.floor(rng() * 5),
              skip: gridN >= 3 && rng() < 0.16,
            }))
          );

        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const qx = gx < halfN ? gx : gridN - 1 - gx;
            const qy = gy < halfN ? gy : gridN - 1 - gy;
            const spec = baseGrid[qy][qx];
            if (spec.skip) continue;

            let ori = spec.orient;
            if (symType === 0) {
              // 4-way reflection flips orientation cleanly across axes
              if (gx >= halfN) ori = (ori + 1) % 4;
              if (gy >= halfN) ori = (ori + 2) % 4;
            } else if (symType === 1) {
              // 90° rotational symmetry across quadrants
              const qIdx = (gx >= halfN ? 1 : 0) + (gy >= halfN ? 2 : 0);
              ori = (ori + qIdx) % 4;
            } else {
              // Checkerboard alternating twist
              ori = (ori + ((gx + gy) % 2)) % 4;
            }

            const x0 = -s + gx * cell;
            const y0 = -s + gy * cell;
            const sA = spec.slotA;
            const sB = (spec.slotB === sA ? sA + 1 : spec.slotB) % 5;

            emitTruchetCellTile(
              parts,
              spec.kind,
              ori,
              x0,
              y0,
              cell,
              sA,
              sB,
              bands,
              (gx + gy) % 2 === 0 ? parentA.radii : parentB.radii,
              smooth
            );
          }
        }

        // Optional central medallion accent
        if (rng() > 0.55) {
          const coreR = 0.18 + rng() * 0.18;
          parts.push({
            points: makeParentPolyPts(parentB.radii, 0, 0, coreR, coreR, rotRad, 28),
            closed: true,
            smoothing: smooth * 0.5,
            colorSlot: Math.floor(rng() * 5),
            renderMode: 'fill',
          });
        }
      } else if (family === 1) {
        // Family 1: Concentric Corner & Edge Arc Frame (variable rings, anchors, sweeps & cores)
        const s = 0.88;
        const rings = clamp(hasSeed ? 1 + Math.floor(rng() * 4) : Math.round(order / 3), 1, 4);
        const anchorStyle = Math.floor(rng() * 3); // 0: 4 corners, 1: 4 edge midpoints, 2: both
        const strokeW = clamp((0.15 + rng() * 0.06) / Math.sqrt(rings), 0.045, 0.16);
        const minFrac = 0.28 + rng() * 0.2;
        const spanFrac = 0.36 + rng() * 0.3;

        const corners = [
          { cx: -s, cy: -s, a0: 0, a1: Math.PI / 2 },
          { cx: s, cy: -s, a0: Math.PI / 2, a1: Math.PI },
          { cx: s, cy: s, a0: Math.PI, a1: (3 * Math.PI) / 2 },
          { cx: -s, cy: s, a0: (3 * Math.PI) / 2, a1: TAU },
        ];
        const edgeMids = [
          { cx: 0, cy: -s, a0: 0.12 * Math.PI, a1: 0.88 * Math.PI },
          { cx: s, cy: 0, a0: 0.62 * Math.PI, a1: 1.38 * Math.PI },
          { cx: 0, cy: s, a0: 1.12 * Math.PI, a1: 1.88 * Math.PI },
          { cx: -s, cy: 0, a0: 1.62 * Math.PI, a1: 2.38 * Math.PI },
        ];

        const activeAnchors =
          anchorStyle === 0 ? corners : anchorStyle === 1 ? edgeMids : [...corners, ...edgeMids];
        const skipParity = hasSeed && rng() > 0.65 ? (rng() > 0.5 ? 0 : 1) : -1;

        for (let rIdx = 0; rIdx < rings; rIdx++) {
          const rad = s * (minFrac + (rIdx / Math.max(1, rings)) * spanFrac);
          activeAnchors.forEach((c, cIdx) => {
            if (skipParity >= 0 && (rIdx + cIdx) % 2 === skipParity) return;
            parts.push({
              points: makeArcRibbonPts(c.cx, c.cy, rad, c.a0, c.a1, 20),
              closed: false,
              smoothing: 65,
              colorSlot: (rIdx + cIdx) % 4,
              renderMode: 'stroke',
              strokeRatio: strokeW,
            });
          });
        }

        const centerStyle = Math.floor(rng() * 4);
        if (centerStyle === 0) {
          parts.push({
            points: makeParentPolyPts(parentB.radii, 0, 0, 0.22 + rng() * 0.2, 0.22 + rng() * 0.2, rotRad, 32),
            closed: true,
            smoothing: smooth * 0.5,
            colorSlot: 1,
            renderMode: 'fill',
          });
        } else if (centerStyle === 1) {
          parts.push({
            points: makeParentPolyPts(parentA.radii, 0, 0, 0.36, 0.36, rotRad, 32),
            holePoints: makeCirclePts(0, 0, 0.16, 0.16, 20).reverse(),
            closed: true,
            smoothing: 40,
            colorSlot: 2,
            renderMode: 'fill',
          });
        } else if (centerStyle === 2) {
          const spokes = 4 + Math.floor(rng() * 3) * 2;
          for (let k = 0; k < spokes; k++) {
            const a = (k / spokes) * TAU;
            parts.push({
              points: makeVesicaPts(0, 0, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.34),
              closed: true,
              smoothing: 45,
              colorSlot: k % 3,
              renderMode: 'fill',
            });
          }
        }
      } else if (family === 2) {
        // Family 2: Parametric Vesica Petal Matrix (2×2 or 3×3, variable bulge, orientations & inlays)
        const gridN = hasSeed ? (rng() > 0.45 ? 3 : 2) : 2;
        const s = 0.88;
        const step = (s * 2) / gridN;
        const bulge = 0.24 + rng() * 0.34;
        const diagMode = Math.floor(rng() * 4); // 0: 4-corner star, 1: slash diagonals, 2: orthogonal cross, 3: hollow diamond ring
        const halfN = Math.ceil(gridN / 2);
        const mask = Array.from({ length: halfN }, () =>
          Array.from({ length: halfN }, () => rng() > 0.22)
        );

        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const qx = gx < halfN ? gx : gridN - 1 - gx;
            const qy = gy < halfN ? gy : gridN - 1 - gy;
            if (gridN === 3 && !mask[qy][qx]) continue;
            const x0 = -s + gx * step;
            const y0 = -s + gy * step;
            const x1 = x0 + step;
            const y1 = y0 + step;
            const mx = (x0 + x1) / 2;
            const my = (y0 + y1) / 2;

            if (diagMode === 0) {
              const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
              corners.forEach(([cx, cy], cIdx) => {
                parts.push({
                  points: makeVesicaPts(cx, cy, mx, my, bulge),
                  closed: true,
                  smoothing: 60,
                  colorSlot: (gx + gy + cIdx) % 4,
                  renderMode: 'fill',
                });
              });
            } else if (diagMode === 1) {
              const flip = (gx + gy) % 2 === 0;
              parts.push({
                points: flip ? makeVesicaPts(x0, y0, x1, y1, bulge) : makeVesicaPts(x1, y0, x0, y1, bulge),
                closed: true,
                smoothing: 60,
                colorSlot: (gx + gy) % 3,
                renderMode: 'fill',
              });
            } else if (diagMode === 2) {
              parts.push({
                points: makeVesicaPts(x0, my, x1, my, bulge * 0.85),
                closed: true,
                smoothing: 60,
                colorSlot: (gx + gy) % 3,
                renderMode: 'fill',
              });
              parts.push({
                points: makeVesicaPts(mx, y0, mx, y1, bulge * 0.85),
                closed: true,
                smoothing: 60,
                colorSlot: (gx + gy + 1) % 3,
                renderMode: 'fill',
              });
            } else {
              parts.push({
                points: makeVesicaPts(x0, y0, x1, y0, bulge * 0.7),
                closed: true,
                smoothing: 55,
                colorSlot: (gx + gy) % 4,
                renderMode: 'fill',
              });
              parts.push({
                points: makeVesicaPts(x0, y1, x1, y1, bulge * 0.7),
                closed: true,
                smoothing: 55,
                colorSlot: (gx + gy + 2) % 4,
                renderMode: 'fill',
              });
            }
          }
        }
        if (rng() > 0.5) {
          parts.push({
            points: makeCirclePts(0, 0, 0.16 + rng() * 0.14, 0.16 + rng() * 0.14, 24),
            closed: true,
            smoothing: 70,
            colorSlot: 3,
            renderMode: 'fill',
          });
        }
      } else if (family === 3) {
        // Family 3: Opposing, Quad, & Interwoven Ribbon Arch Bands
        const bands = clamp(hasSeed ? 2 + Math.floor(rng() * 5) : Math.round(order / 2), 2, 6);
        const layout = Math.floor(rng() * 4); // 0: opposing top/bot, 1: 4-way clover, 2: diagonal opposing, 3: concentric wave
        const sw = clamp((0.18 + rng() * 0.06) / bands + 0.025, 0.038, 0.11);
        const anchorDist = 0.76 + rng() * 0.24;
        const sweepPad = 0.06 + rng() * 0.16;

        for (let b = 0; b < bands; b++) {
          const r = 0.2 + (b / Math.max(1, bands - 1)) * (0.48 + rng() * 0.18);
          if (layout === 0) {
            parts.push({
              points: rotatePts(makeArcRibbonPts(0, -anchorDist, r, sweepPad * Math.PI, (1 - sweepPad) * Math.PI, 22), rotRad),
              closed: false,
              smoothing: 70,
              colorSlot: b % 3,
              renderMode: 'stroke',
              strokeRatio: sw,
            });
            parts.push({
              points: rotatePts(makeArcRibbonPts(0, anchorDist, r, (1 + sweepPad) * Math.PI, (2 - sweepPad) * Math.PI, 22), rotRad),
              closed: false,
              smoothing: 70,
              colorSlot: (b + 1) % 3,
              renderMode: 'stroke',
              strokeRatio: sw,
            });
          } else if (layout === 1) {
            const dirs = [
              { x: 0, y: -anchorDist, a0: 0.18 * Math.PI, a1: 0.82 * Math.PI },
              { x: anchorDist, y: 0, a0: 0.68 * Math.PI, a1: 1.32 * Math.PI },
              { x: 0, y: anchorDist, a0: 1.18 * Math.PI, a1: 1.82 * Math.PI },
              { x: -anchorDist, y: 0, a0: 1.68 * Math.PI, a1: 2.32 * Math.PI },
            ];
            dirs.forEach((d, dIdx) => {
              parts.push({
                points: makeArcRibbonPts(d.x, d.y, r * 0.82, d.a0, d.a1, 18),
                closed: false,
                smoothing: 70,
                colorSlot: (b + dIdx) % 4,
                renderMode: 'stroke',
                strokeRatio: sw,
              });
            });
          } else if (layout === 2) {
            parts.push({
              points: makeArcRibbonPts(-anchorDist * 0.72, -anchorDist * 0.72, r * 1.15, -0.05 * Math.PI, 0.55 * Math.PI, 22),
              closed: false,
              smoothing: 70,
              colorSlot: b % 3,
              renderMode: 'stroke',
              strokeRatio: sw,
            });
            parts.push({
              points: makeArcRibbonPts(anchorDist * 0.72, anchorDist * 0.72, r * 1.15, 0.95 * Math.PI, 1.55 * Math.PI, 22),
              closed: false,
              smoothing: 70,
              colorSlot: (b + 2) % 4,
              renderMode: 'stroke',
              strokeRatio: sw,
            });
          } else {
            // S-wave intertwined pair
            const yOff = (b - (bands - 1) / 2) * (0.3 / Math.max(1, bands - 1));
            const wavePts: ShapePartPoint[] = [];
            const amp = 0.24 + rng() * 0.24;
            const freq = 1 + Math.floor(rng() * 2);
            for (let sIdx = 0; sIdx <= 28; sIdx++) {
              const u = -0.85 + (sIdx / 28) * 1.7;
              wavePts.push({ x: u, y: yOff + Math.sin(u * Math.PI * freq) * amp });
            }
            parts.push({
              points: rotatePts(wavePts, rotRad),
              closed: false,
              smoothing: 75,
              colorSlot: b % 4,
              renderMode: 'stroke',
              strokeRatio: sw,
            });
          }
        }
      } else if (family === 4) {
        // Family 4: Seeded Modular Diamond & Parent Checker Lattice (variable N×N, omission pattern & shapes)
        const nGrid = hasSeed ? [2, 3, 4][Math.floor(rng() * 3)] : clamp(Math.round(order / 3) + 1, 2, 4);
        const s = 0.88;
        const cell = (s * 2) / nGrid;
        const halfN = Math.ceil(nGrid / 2);
        const shapeMode = Math.floor(rng() * 4);
        const cellMask = Array.from({ length: halfN }, () =>
          Array.from({ length: halfN }, () => Math.floor(rng() * 4)) // 0: skip, 1: parentA, 2: parentB, 3: arc/diamond
        );
        // Ensure at least half the quadrant is populated
        cellMask[0][0] = 1 + (Math.floor(rng() * 3));

        for (let gy = 0; gy < nGrid; gy++) {
          for (let gx = 0; gx < nGrid; gx++) {
            const qx = gx < halfN ? gx : nGrid - 1 - gx;
            const qy = gy < halfN ? gy : nGrid - 1 - gy;
            const code = cellMask[qy][qx];
            if (code === 0) continue;
            const cx = -s + (gx + 0.5) * cell;
            const cy = -s + (gy + 0.5) * cell;
            const r = cell * (0.34 + (code === 2 ? 0.12 : 0.06));
            if (code === 3 && shapeMode >= 2) {
              parts.push({
                points: makeCirclePts(cx, cy, r, r, 20),
                holePoints: shapeMode === 3 ? makeCirclePts(cx, cy, r * 0.45, r * 0.45, 14).reverse() : undefined,
                closed: true,
                smoothing: 70,
                colorSlot: (gx + gy) % 4,
                renderMode: 'fill',
              });
            } else {
              parts.push({
                points: makeParentPolyPts(
                  code === 1 ? parentA.radii : parentB.radii,
                  cx,
                  cy,
                  r,
                  r,
                  rotRad + (shapeMode % 2 === 0 ? Math.PI / 4 : 0),
                  24
                ),
                closed: true,
                smoothing: smooth * 0.3,
                colorSlot: (gx * 2 + gy + code) % 5,
                renderMode: 'fill',
              });
            }
          }
        }
      } else {
        // Family 5: Radial Quarter-Pipe Truchet Mandala (N-fold symmetric arc rings!)
        const folds = 4 + Math.floor(rng() * 5) * 2; // 4, 6, 8, 10, 12
        const tiers = 2 + Math.floor(rng() * 3); // 2..4
        const sw = clamp(0.11 / Math.sqrt(tiers), 0.04, 0.1);
        for (let tr = 0; tr < tiers; tr++) {
          const rOuter = 0.32 + (tr / Math.max(1, tiers - 1)) * 0.56;
          const arcSpan = (TAU / folds) * (0.45 + rng() * 0.42);
          const offset = tr % 2 === 0 ? 0 : Math.PI / folds;
          const isFilledWedge = rng() > 0.65;
          for (let f = 0; f < folds; f++) {
            const a0 = (f / folds) * TAU + offset;
            parts.push({
              points: isFilledWedge
                ? makeArcWedgePts(0, 0, rOuter, a0, a0 + arcSpan, 14)
                : makeArcRibbonPts(0, 0, rOuter, a0, a0 + arcSpan, 16),
              closed: isFilledWedge,
              smoothing: 60,
              colorSlot: (tr + f) % 4,
              renderMode: isFilledWedge ? 'fill' : 'stroke',
              strokeRatio: sw,
            });
          }
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.2, 0.2, rotRad, 24),
          closed: true,
          smoothing: 50,
          colorSlot: 4,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Truchet Arcs',
      };
    }

    case 'superformula': {
      // Continuous seeded Gielis Superformula parameter space + multi-layer harmonic variations
      const m = hasSeed ? clamp(Math.floor(rng() * 10) + 3, 3, 12) : clamp(order, 3, 12);
      const presets = [
        { n1: 0.45, n2: 1.7, n3: 1.7 },
        { n1: 0.25, n2: 0.65, n3: 0.65 },
        { n1: 1.4, n2: 0.4, n3: 0.4 },
        { n1: 2.2, n2: 6.0, n3: 6.0 },
        { n1: 0.35, n2: 1.0, n3: 2.8 },
        { n1: 0.8, n2: 0.8, n3: 0.8 },
      ];
      const cfg = presets[variant % presets.length];
      const n1 = hasSeed ? 0.24 + rng() * 2.4 : cfg.n1 * (0.7 + t * 0.8);
      const n2 = hasSeed ? 0.35 + rng() * 4.5 : cfg.n2;
      const n3 = hasSeed ? (rng() > 0.4 ? n2 : 0.4 + rng() * 4.2) : cfg.n3;
      const aParam = hasSeed ? 0.75 + rng() * 0.5 : 1;
      const bParam = hasSeed ? 0.75 + rng() * 0.5 : 1;
      const layerStyle = Math.floor(rng() * 4); // 0: 3-layer solid, 1: hollow outer + core, 2: outline + fill, 3: twin offset

      const evalSuper = (theta: number, mVal: number) => {
        const part1 = Math.pow(Math.abs(Math.cos((mVal * theta) / 4) / aParam), n2);
        const part2 = Math.pow(Math.abs(Math.sin((mVal * theta) / 4) / bParam), n3);
        const sum = part1 + part2;
        return sum > 1e-6 ? Math.pow(sum, -1 / Math.max(0.18, n1)) : 1;
      };

      const samples = 96;
      const rawSuper: number[] = [];
      let maxS = 0.01;
      for (let i = 0; i < samples; i++) {
        const th = (i / samples) * TAU;
        const rSup = evalSuper(th, m);
        const rA = samplePolar(parentA.radii, th);
        const rB = samplePolar(parentB.radii, th - rotRad);
        const blendAmt = hasSeed ? 0.18 + rng() * 0.001 : 0.32;
        const blended = rSup * (1 - blendAmt + blendAmt * (rA * (1 - t) + rB * t));
        rawSuper.push(blended);
        if (blended > maxS) maxS = blended;
      }

      const outerPts: ShapePartPoint[] = rawSuper.map((r, i) => {
        const th = (i / samples) * TAU;
        const nr = (r / maxS) * 0.94;
        return { x: Math.cos(th) * nr, y: Math.sin(th) * nr };
      });

      const midScale = hasSeed ? 0.44 + rng() * 0.32 : innerFrac * 0.92;
      const midPts = rotatePts(
        outerPts.map((p) => ({ x: p.x * midScale, y: p.y * midScale })),
        Math.PI / m + rotRad * 0.35
      );

      if (layerStyle === 1) {
        parts.push({
          points: outerPts,
          holePoints: [...midPts].reverse(),
          closed: true,
          smoothing: smooth,
          colorSlot: 0,
          renderMode: 'fill',
        });
      } else if (layerStyle === 2) {
        parts.push({
          points: outerPts,
          closed: true,
          smoothing: smooth,
          colorSlot: 0,
          renderMode: 'stroke',
          strokeRatio: 0.08,
        });
        parts.push({
          points: midPts,
          closed: true,
          smoothing: smooth,
          colorSlot: 2,
          renderMode: 'fill',
        });
      } else {
        parts.push({
          points: outerPts,
          closed: true,
          smoothing: smooth,
          colorSlot: 0,
          renderMode: 'fill',
        });
        parts.push({
          points: midPts,
          closed: true,
          smoothing: smooth,
          colorSlot: 3,
          renderMode: 'fill',
        });
      }

      if (layerStyle !== 3) {
        const coreR = hasSeed ? 0.18 + rng() * 0.24 : innerFrac * 0.48;
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, coreR, coreR, rotRad, 36),
          closed: true,
          smoothing: smooth * 0.6,
          colorSlot: 1,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Superformula',
      };
    }

    case 'spirograph': {
      // Rich Hypotrochoid, Epitrochoid, Fractional Rhodonea Rose & Scallop Ring Engine
      const sub = hasSeed ? Math.floor(rng() * 4) : variant % 3;
      const ratios: [number, number][] = [
        [3, 1], [4, 1], [5, 1], [5, 2], [5, 3], [6, 1], [7, 2], [7, 3],
        [8, 3], [9, 2], [9, 4], [10, 3], [11, 4], [12, 5],
      ];
      const [pNum, qDen] = hasSeed
        ? ratios[Math.floor(rng() * ratios.length)]
        : [clamp(order, 3, 10), 1];

      if (sub === 0) {
        // Hypotrochoid / Epitrochoid Ribbon Knot
        const isEpi = hasSeed && rng() > 0.5;
        const R = 1.0;
        const r = (R * qDen) / pNum;
        const d = r * (hasSeed ? 0.55 + rng() * 1.45 : 0.8 + t * 1.4);
        const steps = 140;
        const maxTheta = TAU * qDen;
        const loopPts: ShapePartPoint[] = [];
        let maxR = 0.01;
        for (let i = 0; i < steps; i++) {
          const th = (i / steps) * maxTheta;
          const x = isEpi
            ? (R + r) * Math.cos(th) - d * Math.cos(((R + r) / r) * th)
            : (R - r) * Math.cos(th) + d * Math.cos(((R - r) / r) * th);
          const y = isEpi
            ? (R + r) * Math.sin(th) - d * Math.sin(((R + r) / r) * th)
            : (R - r) * Math.sin(th) - d * Math.sin(((R - r) / r) * th);
          maxR = Math.max(maxR, Math.hypot(x, y));
          loopPts.push({ x, y });
        }
        const normLoop = loopPts.map((p) => ({ x: (p.x / maxR) * 0.9, y: (p.y / maxR) * 0.9 }));
        const twinLayer = !hasSeed || rng() > 0.35;

        parts.push({
          points: normLoop,
          closed: true,
          smoothing: 80,
          colorSlot: 3,
          renderMode: 'stroke',
          strokeRatio: 0.075 + rng() * 0.03,
        });
        if (twinLayer) {
          parts.push({
            points: rotatePts(normLoop, Math.PI / pNum + rotRad * 0.5),
            closed: true,
            smoothing: 80,
            colorSlot: 0,
            renderMode: 'stroke',
            strokeRatio: 0.055 + rng() * 0.025,
          });
        }
      } else if (sub === 1) {
        // Rhodonea Rose Petal Layers
        const k = clamp(pNum, 3, 12);
        const steps = 120;
        const floorVal = hasSeed ? 0.2 + rng() * 0.42 : 0.45;
        const roseOuter: ShapePartPoint[] = [];
        for (let i = 0; i < steps; i++) {
          const th = (i / steps) * TAU;
          const rParent = samplePolar(parentA.radii, th);
          const rose = floorVal + (1 - floorVal) * Math.abs(Math.cos((k * th) / 2));
          const rad = rose * (0.74 + 0.22 * rParent);
          roseOuter.push({ x: Math.cos(th) * rad, y: Math.sin(th) * rad });
        }
        parts.push({ points: roseOuter, closed: true, smoothing: 85, colorSlot: 0, renderMode: 'fill' });
        const innerScaleR = hasSeed ? 0.52 + rng() * 0.28 : 0.72;
        parts.push({
          points: rotatePts(roseOuter.map((p) => ({ x: p.x * innerScaleR, y: p.y * innerScaleR })), Math.PI / k + rotRad),
          closed: true,
          smoothing: 85,
          colorSlot: 3,
          renderMode: 'fill',
        });
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, innerFrac * 0.48, innerFrac * 0.48, rotRad, 32),
          closed: true,
          smoothing: 60,
          colorSlot: 1,
          renderMode: 'fill',
        });
      } else if (sub === 2) {
        // Scalloped Medallion Ring with Cutout Cavity
        const k = clamp(pNum + (qDen > 1 ? 2 : 0), 5, 16);
        const amp = hasSeed ? 0.08 + rng() * 0.16 : 0.14;
        const steps = 120;
        const outerRing: ShapePartPoint[] = [];
        const innerRing: ShapePartPoint[] = [];
        const holeScale = hasSeed ? 0.34 + rng() * 0.28 : 0.34 + innerFrac * 0.25;
        for (let i = 0; i < steps; i++) {
          const th = (i / steps) * TAU;
          const wave = (0.94 - amp) + amp * Math.cos(k * th);
          outerRing.push({ x: Math.cos(th) * wave, y: Math.sin(th) * wave });
          const innerR = holeScale * samplePolar(parentB.radii, th - rotRad);
          innerRing.push({ x: Math.cos(th) * innerR, y: Math.sin(th) * innerR });
        }
        parts.push({
          points: outerRing,
          holePoints: [...innerRing].reverse(),
          closed: true,
          smoothing: 80,
          colorSlot: 0,
          renderMode: 'fill',
        });
        if (rng() > 0.3) {
          parts.push({
            points: makeCirclePts(0, 0, holeScale * 0.56, holeScale * 0.56, 28),
            closed: true,
            smoothing: 80,
            colorSlot: 1,
            renderMode: 'fill',
          });
        }
      } else {
        // Nested Dual-Frequency Wave Rings (Stroke + Filled Core)
        const rings = 3 + Math.floor(rng() * 3);
        const k1 = 3 + Math.floor(rng() * 7);
        for (let rIdx = 0; rIdx < rings; rIdx++) {
          const baseR = 0.3 + (rIdx / Math.max(1, rings - 1)) * 0.6;
          const waveAmp = 0.05 + rng() * 0.08;
          const pts: ShapePartPoint[] = [];
          for (let sIdx = 0; sIdx < 96; sIdx++) {
            const th = (sIdx / 96) * TAU;
            const r = baseR + waveAmp * Math.cos(k1 * th + rIdx * 0.6);
            pts.push({ x: Math.cos(th) * r, y: Math.sin(th) * r });
          }
          parts.push({
            points: pts,
            closed: true,
            smoothing: 80,
            colorSlot: rIdx % 4,
            renderMode: 'stroke',
            strokeRatio: 0.055,
          });
        }
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Spirograph',
      };
    }

    case 'vortex': {
      // Recursive Nested Vortex / Concentric Echoes / Nautilus Coils
      const count = hasSeed ? 3 + Math.floor(rng() * 8) : clamp(order, 3, 10);
      const sub = hasSeed ? Math.floor(rng() * 4) : variant % 3;
      const baseChoice = hasSeed ? Math.floor(rng() * 4) : 0;
      const polySides = 3 + Math.floor(rng() * 6); // 3..8

      const makeLayer = (cx: number, cy: number, rx: number, ry: number, ang: number) => {
        if (baseChoice === 1) return makeRegularPolyPts(cx, cy, rx, polySides, ang);
        if (baseChoice === 2) return makeParentPolyPts(parentA.radii, cx, cy, rx, ry, ang, 44);
        if (baseChoice === 3) return makeParentPolyPts(parentB.radii, cx, cy, rx, ry, ang, 44);
        return makeParentPolyPts(hybridRadii, cx, cy, rx, ry, ang, 48);
      };

      if (sub === 0) {
        // Kinetic Twisted Wireframe Vortex
        const dir = hasSeed && rng() > 0.5 ? -1 : 1;
        const twistStep = (dir * (hasSeed ? 8 + rng() * 26 : 10 + t * 24) * Math.PI) / 180;
        const decay = hasSeed ? 0.65 + rng() * 0.24 : 0.78;
        for (let i = 0; i < count; i++) {
          const frac = 1 - (i / count) * decay;
          const ang = i * twistStep + rotRad * 0.25;
          parts.push({
            points: makeLayer(0, 0, frac * 0.94, frac * 0.94, ang),
            closed: true,
            smoothing: smooth * 0.3,
            colorSlot: i % 3,
            renderMode: 'stroke',
            strokeRatio: clamp(0.068 - i * 0.003, 0.024, 0.068),
          });
        }
      } else if (sub === 1) {
        // Bold Concentric Bullseye / Target Bands (alternating twist & shapes)
        const rings = clamp(count, 3, 7);
        const twist = hasSeed ? (rng() - 0.5) * 0.5 : 0;
        for (let i = 0; i < rings; i++) {
          const frac = 1 - (i / rings) * 0.84;
          const srcRadii = i % 2 === 0 ? parentA.radii : parentB.radii;
          parts.push({
            points: makeParentPolyPts(srcRadii, 0, 0, frac * 0.94, frac * 0.94, rotRad * (i % 2) + i * twist, 48),
            closed: true,
            smoothing: smooth,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
      } else if (sub === 2) {
        // Offset Nautilus / Stacked Coil Echoes
        const rings = clamp(count, 4, 9);
        const spiralTwist = hasSeed ? 0.2 + rng() * 0.55 : 0.35;
        const squash = hasSeed ? 0.58 + rng() * 0.42 : 0.72 + t * 0.28;
        const filled = hasSeed && rng() > 0.6;
        for (let i = 0; i < rings; i++) {
          const frac = 1 - (i / rings) * 0.62;
          const shiftAngle = rotRad + i * spiralTwist;
          const offset = (i / rings) * (0.24 + rng() * 0.14);
          parts.push({
            points: makeLayer(
              Math.cos(shiftAngle) * offset,
              Math.sin(shiftAngle) * offset,
              frac * 0.74,
              frac * 0.74 * squash,
              rotRad * 0.2 + i * 0.12
            ),
            closed: true,
            smoothing: smooth,
            colorSlot: i % 4,
            renderMode: filled ? 'fill' : 'stroke',
            strokeRatio: 0.046,
          });
        }
      } else {
        // Twin Counter-Rotating Vortex Spirals
        const rings = clamp(Math.min(6, count), 3, 6);
        for (let i = 0; i < rings; i++) {
          const frac = 1 - (i / rings) * 0.72;
          const ang = i * 0.28;
          parts.push({
            points: makeRegularPolyPts(0, 0, frac * 0.92, polySides, ang),
            closed: true,
            smoothing: 0,
            colorSlot: i % 2 === 0 ? 0 : 2,
            renderMode: 'stroke',
            strokeRatio: 0.048,
          });
          parts.push({
            points: makeRegularPolyPts(0, 0, frac * 0.84, polySides, -ang + Math.PI / polySides),
            closed: true,
            smoothing: 0,
            colorSlot: i % 2 === 0 ? 1 : 3,
            renderMode: 'stroke',
            strokeRatio: 0.038,
          });
        }
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Golden Vortex',
      };
    }

    case 'phyllotaxis': {
      // Botanical Golden/Lucas/Silver Angle Spirals, Halftone Dot Grids & Concentric Rings
      const sub = hasSeed ? Math.floor(rng() * 4) : variant % 3;

      if (sub === 0) {
        // Parametric Phyllotaxis Spiral (variable divergence angle & dot growth direction)
        const total = hasSeed ? 12 + Math.floor(rng() * 28) : clamp(order * 4, 12, 42);
        const divAngles = [GOLDEN_ANGLE, (99.5 * Math.PI) / 180, (148.7 * Math.PI) / 180, (137.5 * Math.PI) / 180];
        const divAngle = hasSeed ? divAngles[Math.floor(rng() * divAngles.length)] : GOLDEN_ANGLE;
        const growOutward = !hasSeed || rng() > 0.45;
        const baseDotR = clamp(0.24 / Math.sqrt(total / 8), 0.055, 0.15);
        for (let k = 1; k <= total; k++) {
          const frac = k / total;
          const rNorm = Math.sqrt(frac) * 0.86;
          const theta = k * divAngle + rotRad;
          const env = samplePolar(parentA.radii, theta);
          const px = Math.cos(theta) * rNorm * (0.7 + 0.3 * env);
          const py = Math.sin(theta) * rNorm * (0.7 + 0.3 * env);
          const dotSize = baseDotR * (growOutward ? 0.55 + frac * 0.75 : 1.2 - frac * 0.55);
          parts.push({
            points: makeParentPolyPts(parentB.radii, px, py, dotSize, dotSize, theta, 18),
            closed: true,
            smoothing: smooth * 0.6,
            colorSlot: k % 5,
            renderMode: 'fill',
          });
        }
      } else if (sub === 1) {
        // Architectural Halftone Dot Matrix masked by Parent A (square or hex stagger!)
        const gridN = hasSeed ? 4 + Math.floor(rng() * 4) : clamp(Math.round(order * 0.65) + 2, 4, 7);
        const hexStagger = hasSeed && rng() > 0.5;
        const span = 1.66;
        const step = span / (gridN - 1);
        const invertFalloff = hasSeed && rng() > 0.55;
        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const x = -span / 2 + gx * step + (hexStagger && gy % 2 === 1 ? step * 0.45 : 0);
            const y = -span / 2 + gy * step;
            const dist = Math.hypot(x, y);
            const theta = Math.atan2(y, x);
            const limit = samplePolar(parentA.radii, theta) * 1.08;
            if (dist <= limit) {
              const normD = dist / Math.max(0.2, limit);
              const falloff = invertFalloff
                ? clamp(0.42 + normD * 0.58, 0.42, 1)
                : clamp(1 - normD * 0.5, 0.42, 1);
              const r = step * 0.38 * falloff;
              parts.push({
                points: makeParentPolyPts(parentB.radii, x, y, r, r, rotRad, 18),
                closed: true,
                smoothing: 65,
                colorSlot: (gx + gy) % 4,
                renderMode: 'fill',
              });
            }
          }
        }
      } else if (sub === 2) {
        // Radiating Sunburst Star-Spokes with Tip Ornaments
        const spokes = hasSeed ? 6 + Math.floor(rng() * 14) : clamp(order * 2, 8, 20);
        const tipDots = hasSeed && rng() > 0.4;
        const innerGap = hasSeed ? rng() * 0.25 : 0;
        for (let i = 0; i < spokes; i++) {
          const a = (i / spokes) * TAU + rotRad;
          const len = i % 2 === 0 ? 0.9 : 0.56 + rng() * 0.28;
          parts.push({
            points: [
              { x: Math.cos(a) * innerGap, y: Math.sin(a) * innerGap },
              { x: Math.cos(a) * len, y: Math.sin(a) * len },
            ],
            closed: false,
            smoothing: 0,
            colorSlot: i % 3,
            renderMode: 'stroke',
            strokeRatio: clamp(0.14 / Math.sqrt(spokes / 4), 0.04, 0.09),
          });
          if (tipDots && i % 2 === 0) {
            parts.push({
              points: makeCirclePts(Math.cos(a) * len, Math.sin(a) * len, 0.075, 0.075, 14),
              closed: true,
              smoothing: 70,
              colorSlot: (i + 1) % 4,
              renderMode: 'fill',
            });
          }
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.22 + rng() * 0.1, 0.22 + rng() * 0.1, rotRad, 24),
          closed: true,
          smoothing: 50,
          colorSlot: 3,
          renderMode: 'fill',
        });
      } else {
        // Concentric Planetary Bead Rings
        const rings = 2 + Math.floor(rng() * 3);
        for (let rIdx = 1; rIdx <= rings; rIdx++) {
          const orbit = (rIdx / rings) * 0.8;
          const count = 4 + rIdx * (2 + Math.floor(rng() * 3));
          const dotR = clamp(0.32 / Math.sqrt(count), 0.06, 0.16);
          for (let k = 0; k < count; k++) {
            const a = (k / count) * TAU + rIdx * 0.35;
            parts.push({
              points: makeParentPolyPts(
                rIdx % 2 === 0 ? parentA.radii : parentB.radii,
                Math.cos(a) * orbit,
                Math.sin(a) * orbit,
                dotR,
                dotR,
                a,
                16
              ),
              closed: true,
              smoothing: 60,
              colorSlot: (rIdx + k) % 4,
              renderMode: 'fill',
            });
          }
        }
        parts.push({
          points: makeCirclePts(0, 0, 0.18, 0.18, 20),
          closed: true,
          smoothing: 70,
          colorSlot: 4,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Phyllotaxis',
      };
    }

    case 'stripes': {
      // Optical Stripes, Rainbow Arches, Chevron Bands & Sunburst Wedges
      const sub = hasSeed ? Math.floor(rng() * 4) : variant % 3;

      if (sub === 0) {
        // Concentric Rainbow / Doorway Arches (variable arch count, stem height & orientation)
        const arches = hasSeed ? 3 + Math.floor(rng() * 5) : clamp(order, 3, 7);
        const stemY = hasSeed ? 0.35 + rng() * 0.55 : 0.86;
        const archCenterY = hasSeed ? -0.22 + rng() * 0.3 : -0.05;
        const angleSnap = hasSeed ? Math.floor(rng() * 4) * (Math.PI / 2) : rotRad * 0.25;
        for (let i = 0; i < arches; i++) {
          const r = 0.18 + (i / Math.max(1, arches - 1)) * 0.7;
          const archPts: ShapePartPoint[] = [{ x: -r, y: stemY }];
          const arcSteps = 22;
          for (let s = 0; s <= arcSteps; s++) {
            const a = Math.PI + (s / arcSteps) * Math.PI;
            archPts.push({ x: Math.cos(a) * r, y: archCenterY + Math.sin(a) * r });
          }
          archPts.push({ x: r, y: stemY });
          parts.push({
            points: rotatePts(archPts, angleSnap),
            closed: false,
            smoothing: 45,
            colorSlot: i % 5,
            renderMode: 'stroke',
            strokeRatio: clamp(0.3 / arches, 0.042, 0.1),
          });
        }
      } else if (sub === 1) {
        // Parallel Bold Stripes Clipped Inside Hybrid Silhouette (variable angle, count & duty cycle)
        const bandCount = hasSeed ? 4 + Math.floor(rng() * 9) : clamp(order + 2, 4, 12);
        const stripeAngle = hasSeed ? Math.floor(rng() * 8) * (Math.PI / 8) : rotRad;
        const duty = hasSeed ? 0.32 + rng() * 0.44 : 0.45 + t * 0.35;
        const span = 2.4;
        const bandW = span / bandCount;
        parts.push({
          points: makeParentPolyPts(hybridRadii, 0, 0, 0.94, 0.94, 0, 60),
          closed: true,
          smoothing: smooth,
          colorSlot: 1,
          renderMode: 'fill',
        });
        for (let b = 0; b < bandCount; b += 2) {
          const x0 = -span / 2 + b * bandW;
          const x1 = x0 + bandW * duty;
          parts.push({
            points: rotatePts(makeRectPts(x0, -1.4, x1, 1.4), stripeAngle),
            closed: true,
            smoothing: 0,
            colorSlot: (b / 2) % 3 === 0 ? 0 : 2,
            renderMode: 'fill',
            clipToOuter: true,
          });
        }
      } else if (sub === 2) {
        // Optical Sunburst Ray Wedges Clipped Inside Hybrid Silhouette
        const wedges = hasSeed ? (4 + Math.floor(rng() * 8)) * 2 : clamp(order * 2, 8, 20);
        const originShiftX = hasSeed && rng() > 0.5 ? (rng() - 0.5) * 0.55 : 0;
        const originShiftY = hasSeed && rng() > 0.5 ? (rng() - 0.5) * 0.55 : 0;
        parts.push({
          points: makeParentPolyPts(hybridRadii, 0, 0, 0.94, 0.94, 0, 60),
          closed: true,
          smoothing: smooth,
          colorSlot: 1,
          renderMode: 'fill',
        });
        for (let w = 0; w < wedges; w += 2) {
          const a0 = (w / wedges) * TAU + rotRad;
          const a1 = ((w + 1) / wedges) * TAU + rotRad;
          parts.push({
            points: makeArcWedgePts(originShiftX, originShiftY, 1.85, a0, a1, 4),
            closed: true,
            smoothing: 0,
            colorSlot: (w / 2) % 3 === 0 ? 2 : (w / 2) % 3 === 1 ? 3 : 0,
            renderMode: 'fill',
            clipToOuter: true,
          });
        }
      } else {
        // Optical Chevron / Zigzag Ribbons Clipped Inside Hybrid Silhouette
        const chevrons = 3 + Math.floor(rng() * 5);
        const depth = 0.2 + rng() * 0.28;
        parts.push({
          points: makeParentPolyPts(hybridRadii, 0, 0, 0.94, 0.94, 0, 60),
          closed: true,
          smoothing: smooth,
          colorSlot: 1,
          renderMode: 'fill',
        });
        const step = 1.9 / chevrons;
        for (let c = 0; c < chevrons; c++) {
          const yBase = -0.95 + c * step;
          const thick = step * 0.48;
          const pts: ShapePartPoint[] = [
            { x: -1.1, y: yBase + depth },
            { x: 0, y: yBase },
            { x: 1.1, y: yBase + depth },
            { x: 1.1, y: yBase + depth + thick },
            { x: 0, y: yBase + thick },
            { x: -1.1, y: yBase + depth + thick },
          ];
          parts.push({
            points: rotatePts(pts, hasSeed ? Math.floor(rng() * 4) * (Math.PI / 2) : 0),
            closed: true,
            smoothing: 0,
            colorSlot: c % 3 === 0 ? 0 : 2,
            renderMode: 'fill',
            clipToOuter: true,
          });
        }
      }

      return {
        parts,
        radii: sub === 0 ? computeEnvelopeRadiiFromParts(parts, hybridRadii) : hybridRadii,
        algorithmTag: 'Optical Stripes',
      };
    }

    case 'totem': {
      // Combinatorial Architectural Stacks, Twin Columns & Bilateral Botanical Totems
      const sub = hasSeed ? Math.floor(rng() * 3) : variant % 3;

      if (sub === 0) {
        // Multi-Tier Architectural Totem (every tier independently picks from 6 crisp silhouettes!)
        const tiers = hasSeed ? 3 + Math.floor(rng() * 4) : clamp(Math.round(order / 2) + 1, 3, 5);
        const h = 1.76 / tiers;
        for (let i = 0; i < tiers; i++) {
          const y0 = -0.88 + i * h;
          const y1 = y0 + h;
          const cy = (y0 + y1) / 2;
          const tierKind = hasSeed ? Math.floor(rng() * 6) : i % 2;
          const halfW = clamp(h * (0.7 + rng() * 0.45), 0.24, 0.78);
          let pts: ShapePartPoint[];
          if (tierKind === 0) {
            pts = makeArcWedgePts(0, y1, Math.min(halfW, h * 0.96), Math.PI, TAU, 18);
          } else if (tierKind === 1) {
            pts = makeArcWedgePts(0, y0, Math.min(halfW, h * 0.96), 0, Math.PI, 18);
          } else if (tierKind === 2) {
            pts = [{ x: 0, y: y0 }, { x: halfW, y: y1 }, { x: -halfW, y: y1 }];
          } else if (tierKind === 3) {
            pts = [{ x: -halfW, y: y0 }, { x: halfW, y: y0 }, { x: halfW * 0.55, y: y1 }, { x: -halfW * 0.55, y: y1 }];
          } else if (tierKind === 4) {
            pts = makeCirclePts(0, cy, Math.min(halfW, h * 0.48), h * 0.48, 22);
          } else {
            pts = [{ x: 0, y: y0 }, { x: halfW, y: cy }, { x: 0, y: y1 }, { x: -halfW, y: cy }];
          }
          parts.push({
            points: pts,
            closed: true,
            smoothing: tierKind <= 1 || tierKind === 4 ? 25 : 0,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
      } else if (sub === 1) {
        // Twin Stacked Columns of Modular Silhouettes (mirrored or alternating)
        const rows = hasSeed ? 2 + Math.floor(rng() * 3) : clamp(Math.round(order / 2), 2, 4);
        const mirrorCols = !hasSeed || rng() > 0.45;
        const rowH = 1.72 / rows;
        const colOffsets = [-0.42, 0.42];
        for (let r = 0; r < rows; r++) {
          const cy = -0.86 + (r + 0.5) * rowH;
          const leftKind = Math.floor(rng() * 5);
          const rightKind = mirrorCols ? leftKind : Math.floor(rng() * 5);
          const kinds = [leftKind, rightKind];
          colOffsets.forEach((cx, cIdx) => {
            const k = kinds[cIdx];
            const pts =
              k === 0
                ? makeArcWedgePts(cx, cy + rowH * 0.46, Math.min(0.4, rowH * 0.9), Math.PI, TAU, 16)
                : k === 1
                ? [
                    { x: cx, y: cy - rowH * 0.48 },
                    { x: cx + 0.4, y: cy + rowH * 0.46 },
                    { x: cx - 0.4, y: cy + rowH * 0.46 },
                  ]
                : k === 2
                ? makeCirclePts(cx, cy, Math.min(0.36, rowH * 0.45), Math.min(0.36, rowH * 0.45), 20)
                : k === 3
                ? makeRectPts(cx - 0.36, cy - rowH * 0.42, cx + 0.36, cy + rowH * 0.42)
                : makeArcWedgePts(cx, cy - rowH * 0.46, Math.min(0.4, rowH * 0.9), 0, Math.PI, 16);
            parts.push({
              points: pts,
              closed: true,
              smoothing: k === 0 || k === 2 || k === 4 ? 20 : 0,
              colorSlot: (r * 2 + cIdx) % 5,
              renderMode: 'fill',
            });
          });
        }
      } else {
        // Bilateral Botanical / Butterfly Totem with Variable Leaf Geometry & Crown
        const pairs = hasSeed ? 2 + Math.floor(rng() * 3) : clamp(Math.round(order / 2), 2, 4);
        const leafAngle = 0.28 + rng() * 0.55;
        const leafCurve = (rng() - 0.5) * 0.4;
        const leafW = 0.16 + rng() * 0.14;
        parts.push({
          points: [{ x: 0, y: -0.45 }, { x: 0, y: 0.88 }],
          closed: false,
          smoothing: 0,
          colorSlot: 4,
          renderMode: 'stroke',
          strokeRatio: 0.075,
        });
        for (let p = 0; p < pairs; p++) {
          const py = -0.05 + (p / Math.max(1, pairs - 1)) * 0.68;
          const leafLen = 0.48 + rng() * 0.3;
          const rightLeaf = makePetalPts(0, py, leafLen, leafW, -leafAngle, leafCurve);
          const leftLeaf = mirrorPtsX(rightLeaf);
          parts.push({ points: rightLeaf, closed: true, smoothing: 70, colorSlot: p % 2 === 0 ? 4 : 0, renderMode: 'fill' });
          parts.push({ points: leftLeaf, closed: true, smoothing: 70, colorSlot: p % 2 === 0 ? 4 : 0, renderMode: 'fill' });
        }
        const crownR = 0.32 + rng() * 0.18;
        parts.push({
          points: makeParentPolyPts(parentA.radii, 0, -0.48, crownR, crownR, rotRad, 36),
          closed: true,
          smoothing: 65,
          colorSlot: 3,
          renderMode: 'fill',
        });
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, -0.48, crownR * 0.48, crownR * 0.48, rotRad, 24),
          closed: true,
          smoothing: 55,
          colorSlot: 1,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Totem Stack',
      };
    }

    case 'lissajous': {
      // Parametric Lissajous Harmonic Ribbon Knots with 14 Coprime Frequency Ratios
      const ratios: [number, number][] = [
        [1, 2], [1, 3], [2, 3], [2, 5], [3, 4], [3, 5], [3, 7],
        [4, 5], [4, 7], [5, 6], [5, 7], [5, 8], [6, 7], [2, 7],
      ];
      const [aFreq, bFreq] = hasSeed
        ? ratios[Math.floor(rng() * ratios.length)]
        : ratios[(order + variant) % ratios.length];
      const delta = hasSeed
        ? (0.15 + rng() * 1.35) * Math.PI
        : (Math.PI / 2) * (0.4 + t * 0.8) + rotRad * 0.5;
      const steps = 136;
      const curve1: ShapePartPoint[] = [];
      const curve2: ShapePartPoint[] = [];
      const scale2 = hasSeed ? 0.54 + rng() * 0.28 : 0.68;
      const phase2 = hasSeed ? 0.2 + rng() * 0.8 : Math.PI / 4;
      for (let i = 0; i < steps; i++) {
        const u = (i / steps) * TAU;
        curve1.push({
          x: Math.sin(aFreq * u + delta) * 0.86,
          y: Math.sin(bFreq * u) * 0.86,
        });
        curve2.push({
          x: Math.sin(aFreq * u + delta + phase2) * scale2,
          y: Math.sin(bFreq * u + phase2 * 0.6) * scale2,
        });
      }

      const styleKind = Math.floor(rng() * 3);
      parts.push({
        points: curve1,
        closed: true,
        smoothing: 85,
        colorSlot: 0,
        renderMode: styleKind === 2 ? 'both' : 'stroke',
        strokeRatio: 0.075 + rng() * 0.025,
      });
      if (styleKind !== 2) {
        parts.push({
          points: styleKind === 1 ? mirrorPtsY(curve2) : curve2,
          closed: true,
          smoothing: 85,
          colorSlot: 3,
          renderMode: 'stroke',
          strokeRatio: 0.055 + rng() * 0.02,
        });
      }
      if (rng() > 0.35) {
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.16 + rng() * 0.14, 0.16 + rng() * 0.14, rotRad, 28),
          closed: true,
          smoothing: 60,
          colorSlot: 1,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Lissajous Knot',
      };
    }

    default:
      return { parts: [], radii: hybridRadii, algorithmTag: 'Hybrid' };
  }
}

export interface ResolvedSvgPart {
  d: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  fillRule: 'nonzero' | 'evenodd';
  opacity: number;
  clipToOuter: boolean;
}

function buildPartSubpath(pts: Point2D[], smoothing: number, closed: boolean): string {
  const m = pts.length;
  if (m < 2) return '';
  const fmt = (v: number) => v.toFixed(2);

  if (!closed) {
    if (smoothing <= 15 || m < 3) {
      return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmt(p.x)} ${fmt(p.y)}`).join(' ');
    }
    const tension = clamp(smoothing / 100, 0.15, 0.9) * 0.22;
    let d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
    for (let i = 0; i < m - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(m - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) * tension;
      const cp1y = p1.y + (p2.y - p0.y) * tension;
      const cp2x = p2.x - (p3.x - p1.x) * tension;
      const cp2y = p2.y - (p3.y - p1.y) * tension;
      d += ` C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2.x)} ${fmt(p2.y)}`;
    }
    return d;
  }

  if (m < 3) return '';
  if (smoothing <= 12) {
    let d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
    for (let i = 1; i < m; i++) {
      d += ` L ${fmt(pts[i].x)} ${fmt(pts[i].y)}`;
    }
    return `${d} Z`;
  }

  const tension = clamp(smoothing / 100, 0.15, 0.9) * 0.25;
  let d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
  for (let i = 0; i < m; i++) {
    const p0 = pts[(i - 1 + m) % m];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % m];
    const p3 = pts[(i + 2) % m];
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  return `${d} Z`;
}

/**
 * Resolves palette colors for a multi-part shape, strictly enforcing `maxColors` (1..5).
 */
export function resolvePartColor(
  colorSlot: number,
  style?: Partial<ElementStyle>,
  useCurrentColor = false
): string {
  if (useCurrentColor) return 'currentColor';
  const baseFill = style?.fillColor ?? '#1D5BD6';
  const maxColors = clamp(Math.round(style?.maxColors ?? MAX_PALETTE_COLORS), 1, MAX_PALETTE_COLORS);
  const rawPal =
    style?.palette && style.palette.length >= 1
      ? style.palette.slice(0, MAX_PALETTE_COLORS)
      : DEFAULT_MULTI_PALETTE;
  const activePal = rawPal.slice(0, maxColors);

  // Strict 1-color mode: always use the primary active color
  if (maxColors === 1) {
    return activePal[0] ?? baseFill;
  }

  const useMulti = style?.multiColor !== false;
  if (useMulti && activePal.length >= 1) {
    return activePal[((colorSlot % activePal.length) + activePal.length) % activePal.length];
  }

  // Monochrome tonal progression from baseFill (clamped to maxColors shades)
  const monoFactors = [1.0, 1.32, 0.72, 1.55, 0.52].slice(0, maxColors);
  return shadeHexColor(baseFill, monoFactors[colorSlot % monoFactors.length]);
}

/**
 * Converts a multi-part ShapeDNA into concrete SVG paths in artboard coordinates,
 * applying aspect ratio, rotation, optional Grid Map / Pixel-Perfect constraints,
 * and active palette/maxColors/stroke styles.
 */
export function resolveShapeParts(
  shape: ShapeDNA,
  cx: number,
  cy: number,
  radiusPx: number,
  rotationDeg = 0,
  style?: Partial<ElementStyle>,
  gridMap?: GridMapConfig,
  artboardSize?: number,
  useCurrentColor = false,
  strokeScale = 1
): ResolvedSvgPart[] {
  if (!shape.parts || shape.parts.length === 0) return [];

  const mods: ShapeModifiers = shape.modifiers ?? {
    sweepAngle: 360,
    sliceOffset: 0,
    aspectX: 1,
    aspectY: 1,
  };

  const rotRad = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const aspectX = clamp(mods.aspectX ?? 1, 0.4, 1.8);
  const aspectY = clamp(mods.aspectY ?? 1, 0.4, 1.8);
  const normAspect = Math.max(aspectX, aspectY, 1);
  const rx = (radiusPx * aspectX) / normAspect;
  const ry = (radiusPx * aspectY) / normAspect;

  const transformPoints = (rawPts: ShapePartPoint[], closed: boolean): Point2D[] => {
    const mapped = rawPts.map((p) => {
      const lx = p.x * rx;
      const ly = p.y * ry;
      return {
        x: cx + lx * cosR - ly * sinR,
        y: cy + lx * sinR + ly * cosR,
      };
    });
    if (gridMap && gridMap.enabled) {
      const gridCenter = artboardSize ? artboardSize / 2 : cx;
      const gridHalf = artboardSize ? artboardSize * 0.44 : radiusPx;
      return applyGridConstraintToPoints(mapped, gridCenter, gridCenter, gridHalf, gridMap, closed);
    }
    return mapped;
  };

  const outlineOnly = style?.fillType === 'none';
  const userStrokeW = (style?.strokeWidth ?? 0) * strokeScale;
  const userStrokeColor = style?.strokeColor ?? '#0F172A';
  const crisp = Boolean(gridMap && gridMap.enabled && (gridMap.pixelPerfect || gridMap.strength >= 60));

  return shape.parts.map((part) => {
    const pts = transformPoints(part.points, part.closed);
    let d = buildPartSubpath(pts, crisp ? 0 : part.smoothing, part.closed);
    if (part.holePoints && part.holePoints.length >= 3) {
      const holePts = transformPoints(part.holePoints, true);
      d += ` ${buildPartSubpath(holePts, crisp ? 0 : part.smoothing, true)}`;
    }

    const slotColor = resolvePartColor(part.colorSlot, style, useCurrentColor);
    const nativeStrokeW = Math.max(1, (part.strokeRatio ?? 0.08) * radiusPx * strokeScale);

    let fill = 'none';
    let stroke = 'none';
    let strokeWidth = 0;

    if (part.renderMode === 'stroke') {
      fill = 'none';
      stroke = outlineOnly ? userStrokeColor : slotColor;
      strokeWidth = Math.max(nativeStrokeW, userStrokeW);
    } else if (outlineOnly) {
      fill = 'none';
      stroke = userStrokeW > 0 ? userStrokeColor : slotColor;
      strokeWidth = Math.max(1.2, userStrokeW || radiusPx * 0.06);
    } else {
      fill = slotColor;
      if (part.renderMode === 'both') {
        stroke = userStrokeW > 0 ? userStrokeColor : slotColor;
        strokeWidth = Math.max(nativeStrokeW, userStrokeW);
      } else if (userStrokeW > 0) {
        stroke = userStrokeColor;
        strokeWidth = userStrokeW;
      }
    }

    return {
      d,
      fill,
      stroke,
      strokeWidth: Number(strokeWidth.toFixed(2)),
      fillRule: part.holePoints ? 'evenodd' : 'nonzero',
      opacity: part.opacity ?? 1,
      clipToOuter: Boolean(part.clipToOuter),
    };
  });
}
