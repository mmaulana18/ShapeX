import type {
  BatchConfig,
  BatchItem,
  BreedMode,
  BreedingParams,
  ElementStyle,
  GridMapConfig,
  OverlapMode,
  PrimitiveType,
  ShapeDNA,
  ShapeModifiers,
  UploadedAsset,
} from '../types/studio';
import { computeSafeWorkingDimensions } from './performanceGuard';
import { applyGridConstraintToPoints, type Point2D } from './gridAnd3DEngine';

/**
 * 120 angular samples cleanly divides by 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 30
 * ensuring sharp polygons, stars, and symmetry folds align accurately.
 */
export const CONTOUR_SAMPLES = 120;

export interface PrimitiveMeta {
  type: PrimitiveType;
  label: string;
  category: 'basic' | 'polygon' | 'star' | 'symbol';
  defaultSides?: number;
  defaultInnerRadius?: number;
}

export const PRIMITIVE_CATALOG: PrimitiveMeta[] = [
  { type: 'circle', label: 'Circle', category: 'basic' },
  { type: 'triangle', label: 'Triangle', category: 'basic', defaultSides: 3 },
  { type: 'square', label: 'Square', category: 'basic', defaultSides: 4 },
  { type: 'diamond', label: 'Diamond', category: 'basic', defaultSides: 4 },
  { type: 'pentagon', label: 'Pentagon', category: 'polygon', defaultSides: 5 },
  { type: 'hexagon', label: 'Hexagon', category: 'polygon', defaultSides: 6 },
  { type: 'octagon', label: 'Octagon', category: 'polygon', defaultSides: 8 },
  { type: 'star4', label: '4-Point Star', category: 'star', defaultSides: 4, defaultInnerRadius: 0.4 },
  { type: 'star5', label: '5-Point Star', category: 'star', defaultSides: 5, defaultInnerRadius: 0.44 },
  { type: 'star6', label: '6-Point Star', category: 'star', defaultSides: 6, defaultInnerRadius: 0.52 },
  { type: 'cross', label: 'Cross', category: 'symbol' },
  { type: 'capsule', label: 'Capsule', category: 'symbol' },
  { type: 'crescent', label: 'Crescent', category: 'symbol' },
  { type: 'clover', label: 'Clover', category: 'symbol', defaultSides: 4, defaultInnerRadius: 0.42 },
];

export const BREED_MODES: { id: BreedMode; label: string; desc: string }[] = [
  { id: 'morph', label: 'Morph', desc: 'Smooth ratio interpolation between Parent A & B' },
  { id: 'union', label: 'Union', desc: 'Outer compound silhouette combining both shapes' },
  { id: 'intersect', label: 'Intersect', desc: 'Inner faceted geometric intersection core' },
  { id: 'harmonic', label: 'Harmonic', desc: 'Angular frequency modulation and sharp crests' },
  { id: 'symmetry', label: 'Symmetry', desc: 'Kaleidoscopic radial folds from both parents' },
  { id: 'cutout', label: 'Cutout', desc: 'Parent A shell punched by Parent B inner cavity' },
];

export const OVERLAP_MODES: { id: OverlapMode; label: string; desc: string }[] = [
  { id: 'normal', label: 'Normal', desc: 'Standard layer stacking' },
  { id: 'union', label: 'Union', desc: 'Weld touching shapes into a shared silhouette' },
  { id: 'intersect', label: 'Intersect', desc: 'Reveal only the overlapping shape region' },
  { id: 'exclude', label: 'Exclude', desc: 'Punch out overlapping area into negative space' },
  { id: 'subtract', label: 'Subtract', desc: 'Carve this shape out of shapes beneath it' },
  { id: 'overlay', label: 'Overlay', desc: 'Invert & outline geometry where shapes intersect' },
  { id: 'vivid', label: 'Vivid', desc: 'Faceted double-contour geometric split at overlap' },
];

export const FRACTION_PRESETS: { label: string; sweep: number }[] = [
  { label: '1/1', sweep: 360 },
  { label: '3/4', sweep: 270 },
  { label: '2/3', sweep: 240 },
  { label: '1/2', sweep: 180 },
  { label: '1/3', sweep: 120 },
  { label: '1/4', sweep: 90 },
];

export const DEFAULT_SHAPE_MODIFIERS: ShapeModifiers = {
  sweepAngle: 360,
  sliceOffset: 0,
  aspectX: 1,
  aspectY: 1,
};

function regularPolygonRadius(theta: number, sides: number, phaseOffset = -Math.PI / 2): number {
  const safeSides = Math.max(3, Math.min(16, Math.round(sides)));
  const sector = (2 * Math.PI) / safeSides;
  const a = (((theta - phaseOffset) % sector) + sector) % sector;
  const half = sector / 2;
  const denom = Math.cos(a - half);
  return Math.cos(half) / Math.max(0.15, denom);
}

function starRadius(
  theta: number,
  points: number,
  innerRatio: number,
  phaseOffset = -Math.PI / 2
): number {
  const safePts = Math.max(3, Math.min(16, Math.round(points)));
  const step = Math.PI / safePts;
  const shifted = (((theta - phaseOffset) % (2 * step)) + 2 * step) % (2 * step);
  const t = shifted <= step ? shifted / step : (2 * step - shifted) / step;
  const x0 = 1;
  const y0 = 0;
  const x1 = innerRatio * Math.cos(step);
  const y1 = innerRatio * Math.sin(step);
  const rayAngle = t * step;
  const dx = Math.cos(rayAngle);
  const dy = Math.sin(rayAngle);
  const sx = x1 - x0;
  const sy = y1 - y0;
  const cross = dx * sy - dy * sx;
  if (Math.abs(cross) < 1e-6) return 1;
  const r = (x0 * sy - y0 * sx) / cross;
  return Math.max(0.12, Math.min(1.0, r));
}

function crossRadius(theta: number, armHalfWidth = 0.34): number {
  const ax = Math.abs(Math.cos(theta));
  const ay = Math.abs(Math.sin(theta));
  const rHoriz = Math.min(ax > 1e-5 ? 1 / ax : 99, ay > 1e-5 ? armHalfWidth / ay : 99);
  const rVert = Math.min(ax > 1e-5 ? armHalfWidth / ax : 99, ay > 1e-5 ? 1 / ay : 99);
  return Math.min(1.0, Math.max(rHoriz, rVert));
}

function capsuleRadius(theta: number): number {
  const cx = 0.44;
  const capR = 0.52;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const absSin = Math.abs(sin);
  const absCos = Math.abs(cos);
  if (absSin > 1e-5) {
    const rFlat = capR / absSin;
    if (rFlat * absCos <= cx) {
      return Math.min(1, rFlat);
    }
  }
  const b = -2 * cx * absCos;
  const c = cx * cx - capR * capR;
  const disc = Math.max(0, b * b - 4 * c);
  const r = (-b + Math.sqrt(disc)) / 2;
  return Math.min(1, Math.max(0.15, r));
}

function crescentRadius(theta: number): number {
  const shifted = theta + Math.PI / 6;
  const wave = Math.cos(shifted);
  if (wave > 0.15) {
    return Math.max(0.26, 0.94 - 0.62 * Math.pow((wave - 0.15) / 0.85, 1.35));
  }
  return 0.94;
}

function cloverRadius(theta: number, lobes = 4, innerBase = 0.42): number {
  const safeLobes = Math.max(3, Math.min(12, Math.round(lobes)));
  const lobe = Math.abs(Math.cos((safeLobes * theta) / 2));
  return innerBase + (0.98 - innerBase) * Math.pow(lobe, 0.72);
}

export function computePrimitiveRadii(
  type: PrimitiveType,
  sidesOverride?: number,
  innerRadiusOverride?: number
): number[] {
  const radii: number[] = [];

  for (let i = 0; i < CONTOUR_SAMPLES; i++) {
    const theta = (i / CONTOUR_SAMPLES) * Math.PI * 2;
    let r = 0.92;

    switch (type) {
      case 'circle':
        r = 0.92;
        break;
      case 'triangle':
        r = regularPolygonRadius(theta, sidesOverride ?? 3, -Math.PI / 2) * 0.96;
        break;
      case 'square': {
        const s = sidesOverride ?? 4;
        r = regularPolygonRadius(theta, s, s === 4 ? -Math.PI / 4 : -Math.PI / 2) * 0.94;
        break;
      }
      case 'diamond':
        r = regularPolygonRadius(theta, sidesOverride ?? 4, -Math.PI / 2) * 0.96;
        break;
      case 'pentagon':
        r = regularPolygonRadius(theta, sidesOverride ?? 5, -Math.PI / 2) * 0.95;
        break;
      case 'hexagon':
        r = regularPolygonRadius(theta, sidesOverride ?? 6, -Math.PI / 2) * 0.95;
        break;
      case 'octagon': {
        const s = sidesOverride ?? 8;
        r = regularPolygonRadius(theta, s, s === 8 ? -Math.PI / 8 : -Math.PI / 2) * 0.95;
        break;
      }
      case 'star4':
        r = starRadius(theta, sidesOverride ?? 4, innerRadiusOverride ?? 0.4, -Math.PI / 2) * 0.98;
        break;
      case 'star5':
        r = starRadius(theta, sidesOverride ?? 5, innerRadiusOverride ?? 0.44, -Math.PI / 2) * 0.98;
        break;
      case 'star6':
        r = starRadius(theta, sidesOverride ?? 6, innerRadiusOverride ?? 0.52, -Math.PI / 2) * 0.98;
        break;
      case 'cross':
        r = crossRadius(theta, innerRadiusOverride ? Math.max(0.16, Math.min(0.55, innerRadiusOverride * 0.7)) : 0.34) * 0.95;
        break;
      case 'capsule':
        r = capsuleRadius(theta) * 0.96;
        break;
      case 'crescent':
        r = crescentRadius(theta);
        break;
      case 'clover':
        r = cloverRadius(theta, sidesOverride ?? 4, innerRadiusOverride ?? 0.42);
        break;
    }

    radii.push(Number(Math.max(0.08, Math.min(1.0, r)).toFixed(4)));
  }

  return radii;
}

export function createPrimitiveShape(
  type: PrimitiveType,
  modifiers?: Partial<ShapeModifiers>
): ShapeDNA {
  const meta = PRIMITIVE_CATALOG.find((m) => m.type === type) ?? PRIMITIVE_CATALOG[0];
  const mergedModifiers: ShapeModifiers = {
    ...DEFAULT_SHAPE_MODIFIERS,
    sides: meta.defaultSides,
    innerRadius: meta.defaultInnerRadius,
    ...modifiers,
  };

  const radii = computePrimitiveRadii(type, mergedModifiers.sides, mergedModifiers.innerRadius);
  const defaultSmooth =
    type === 'circle' || type === 'capsule' || type === 'crescent' || type === 'clover' ? 85 : 10;

  return {
    id: `prim-${type}`,
    name: meta.label,
    generation: 0,
    lineage: meta.label,
    radii,
    smoothing: defaultSmooth,
    primitiveType: type,
    modifiers: mergedModifiers,
  };
}

/**
 * Rebuilds a shape with updated geometry modifiers (dynamic polygon/star sides,
 * inner radius, oval aspect stretch, or fraction sweep 1/2, 1/3, 1/4, etc.).
 * Works on both built-in primitives AND multi-generation bred hybrids!
 */
export function applyModifiersToShape(
  shape: ShapeDNA,
  patch: Partial<ShapeModifiers>
): ShapeDNA {
  const prevMods: ShapeModifiers = {
    ...DEFAULT_SHAPE_MODIFIERS,
    ...shape.modifiers,
  };
  const nextMods: ShapeModifiers = {
    ...prevMods,
    ...patch,
  };

  let nextRadii = shape.radii;
  let nextName = shape.name;

  // Dynamically regenerate vertices when changing sides or innerRadius
  if (patch.sides !== undefined || patch.innerRadius !== undefined) {
    if (shape.primitiveType) {
      nextRadii = computePrimitiveRadii(shape.primitiveType, nextMods.sides, nextMods.innerRadius);
      if (nextMods.sides) {
        const isStar = shape.primitiveType.startsWith('star');
        const isClover = shape.primitiveType === 'clover';
        if (isStar) nextName = `${nextMods.sides}-Point Star`;
        else if (isClover) nextName = `${nextMods.sides}-Lobe Clover`;
        else if (
          ['triangle', 'square', 'diamond', 'pentagon', 'hexagon', 'octagon'].includes(
            shape.primitiveType
          )
        ) {
          nextName = `${nextMods.sides}-Gon`;
        }
      }
    } else if (patch.sides !== undefined) {
      // For bred hybrids, modulate the hybrid onto an N-sided symmetric vertex count!
      const s = Math.max(3, Math.min(16, Math.round(patch.sides)));
      const poly = computePrimitiveRadii('hexagon', s);
      nextRadii = shape.radii.map((r, i) =>
        Number(Math.max(0.1, Math.min(0.98, r * 0.45 + poly[i] * 0.55)).toFixed(4))
      );
    }
  }

  return {
    ...shape,
    name: nextName,
    radii: nextRadii,
    modifiers: nextMods,
  };
}

export function getAllPrimitiveShapes(): ShapeDNA[] {
  return PRIMITIVE_CATALOG.map((item) => createPrimitiveShape(item.type));
}

function sampleRotatedRadius(radii: number[], index: number, rotationDeg: number): number {
  const n = radii.length;
  const shift = (rotationDeg / 360) * n;
  const rawIdx = (((index - shift) % n) + n) % n;
  const i0 = Math.floor(rawIdx);
  const i1 = (i0 + 1) % n;
  const frac = rawIdx - i0;
  return radii[i0] * (1 - frac) + radii[i1] * frac;
}

function smoothRadiiCircular(radii: number[], passes: number): number[] {
  let current = [...radii];
  const n = current.length;
  for (let p = 0; p < passes; p++) {
    const next = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const prev = current[(i - 1 + n) % n];
      const curr = current[i];
      const nxt = current[(i + 1) % n];
      next[i] = prev * 0.22 + curr * 0.56 + nxt * 0.22;
    }
    current = next;
  }
  return current;
}

function normalizeRadii(radii: number[], targetMax = 0.95): number[] {
  let maxVal = 0.001;
  for (const r of radii) {
    if (r > maxVal) maxVal = r;
  }
  const factor = targetMax / maxVal;
  return radii.map((r) => Number(Math.max(0.1, Math.min(0.98, r * factor)).toFixed(4)));
}

/**
 * Core Iterative Shape Breeding Engine:
 * Crosses Parent A x Parent B using geometric polar fusion to create a crisp, unique offspring.
 * Preserves aspect ratio & fraction derivatives when inherited from parents.
 */
export function breedShapes(
  parentA: ShapeDNA,
  parentB: ShapeDNA,
  params: BreedingParams,
  customId?: string
): ShapeDNA {
  const n = CONTOUR_SAMPLES;
  const t = Math.max(0, Math.min(1, params.ratio / 100));
  const rawRadii = new Array<number>(n);
  let innerRadii: number[] | undefined;
  let innerScale: number | undefined;
  let innerRotation: number | undefined;

  for (let i = 0; i < n; i++) {
    const rA = parentA.radii[i % parentA.radii.length];
    const rB = sampleRotatedRadius(parentB.radii, i, params.rotationB);

    let r = rA;
    switch (params.mode) {
      case 'morph': {
        r = rA * (1 - t) + rB * t;
        break;
      }
      case 'union': {
        const scaledB = rB * (0.68 + 0.45 * t);
        const scaledA = rA * (1.0 - 0.22 * t);
        const k = 0.06;
        const h = Math.max(k - Math.abs(scaledA - scaledB), 0) / k;
        r = Math.max(scaledA, scaledB) + h * h * k * 0.25;
        break;
      }
      case 'intersect': {
        const scaledB = rB * (1.18 - 0.32 * t);
        const scaledA = rA * (0.85 + 0.22 * t);
        r = Math.min(scaledA, scaledB);
        break;
      }
      case 'harmonic': {
        const diff = Math.abs(rA - rB);
        const harmonicBoost = (params.innerScale / 100) * 0.85;
        const avg = rA * (1 - t * 0.5) + rB * (t * 0.5);
        r = avg * (0.55 + 0.45 * (1 - t)) + diff * (0.8 + harmonicBoost);
        break;
      }
      case 'symmetry': {
        const folds = params.symmetryFolds >= 3 ? params.symmetryFolds : 6;
        const sectorLen = n / folds;
        const posInSector = i % sectorLen;
        const mirroredPos =
          posInSector <= sectorLen / 2 ? posInSector : sectorLen - posInSector;
        const foldedIdx = Math.floor((mirroredPos / (sectorLen / 2)) * (n / 2)) % n;
        const fA = parentA.radii[foldedIdx];
        const fB = sampleRotatedRadius(parentB.radii, foldedIdx, params.rotationB);
        r = fA * (1 - t) + fB * t;
        break;
      }
      case 'cutout': {
        r = rA * (1 - t * 0.28) + rB * (t * 0.28);
        break;
      }
    }

    rawRadii[i] = Math.max(0.1, r);
  }

  let processed = rawRadii;
  if (params.mode !== 'symmetry' && params.symmetryFolds >= 3) {
    const folds = params.symmetryFolds;
    const folded = new Array<number>(n);
    const sector = n / folds;
    for (let i = 0; i < n; i++) {
      const local = i % sector;
      const mirror = local <= sector / 2 ? local : sector - local;
      const srcIdx = Math.floor(mirror) % n;
      folded[i] = processed[srcIdx];
    }
    processed = folded;
  }

  const smoothPasses = params.smoothing >= 70 ? 2 : params.smoothing >= 35 ? 1 : 0;
  if (smoothPasses > 0) {
    processed = smoothRadiiCircular(processed, smoothPasses);
  }

  const normalized = normalizeRadii(processed, 0.94);

  if (params.mode === 'cutout') {
    innerRadii = parentB.radii.map((v) => Number(v.toFixed(4)));
    innerScale = Math.max(0.2, Math.min(0.76, params.innerScale / 100));
    innerRotation = params.rotationB;
  } else if (parentA.innerRadii && t < 0.65) {
    innerRadii = [...parentA.innerRadii];
    innerScale = (parentA.innerScale ?? 0.45) * (1 - t * 0.25);
    innerRotation = (parentA.innerRotation ?? 0) + params.rotationB * 0.25;
  } else if (parentB.innerRadii && t >= 0.35) {
    innerRadii = [...parentB.innerRadii];
    innerScale = (parentB.innerScale ?? 0.45) * (0.75 + t * 0.25);
    innerRotation = (parentB.innerRotation ?? 0) + params.rotationB;
  }

  // Inherit fraction/aspect modifiers smoothly between Parent A and Parent B
  const modA = parentA.modifiers ?? DEFAULT_SHAPE_MODIFIERS;
  const modB = parentB.modifiers ?? DEFAULT_SHAPE_MODIFIERS;
  const inheritedModifiers: ShapeModifiers = {
    sweepAngle: Math.round(modA.sweepAngle * (1 - t) + modB.sweepAngle * t),
    sliceOffset: Math.round(modA.sliceOffset * (1 - t) + modB.sliceOffset * t),
    aspectX: Number((modA.aspectX * (1 - t) + modB.aspectX * t).toFixed(2)),
    aspectY: Number((modA.aspectY * (1 - t) + modB.aspectY * t).toFixed(2)),
  };

  const nextGen = Math.max(parentA.generation, parentB.generation) + 1;
  const shortA = parentA.name.replace(/^Gen\s*\d+\s*·\s*/i, '').slice(0, 14);
  const shortB = parentB.name.replace(/^Gen\s*\d+\s*·\s*/i, '').slice(0, 14);

  return {
    id: customId ?? `hybrid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${shortA} × ${shortB}`,
    generation: nextGen,
    lineage: `G${nextGen}: ${shortA} × ${shortB}`,
    radii: normalized,
    innerRadii,
    innerScale,
    innerRotation,
    smoothing: params.smoothing,
    modifiers: inheritedModifiers,
  };
}

/**
 * Generates exact 2D contour points for any shape, applying:
 * 1) Aspect ratio (oval / rectangular stretch),
 * 2) Fraction slice (1/2, 1/3, 1/4, 2/3, 3/4, or custom sweep angle),
 * 3) Optional Construction Grid Map constraint!
 */
export function shapeToPoints(
  shape: ShapeDNA,
  cx: number,
  cy: number,
  radiusPx: number,
  rotationDeg = 0,
  gridMap?: GridMapConfig,
  artboardSize?: number
): Point2D[] {
  const mods = shape.modifiers ?? DEFAULT_SHAPE_MODIFIERS;
  const n = shape.radii.length;
  const sweep = Math.max(30, Math.min(360, mods.sweepAngle ?? 360));
  const isSliced = sweep < 359;
  const sliceStartRad = ((mods.sliceOffset ?? 0) - 90) * (Math.PI / 180);
  const rotRad = (rotationDeg * Math.PI) / 180;
  const aspectX = Math.max(0.4, Math.min(1.8, mods.aspectX ?? 1));
  const aspectY = Math.max(0.4, Math.min(1.8, mods.aspectY ?? 1));

  // Keep overall radius normalized when stretched so shape stays neatly inside artboard
  const normAspect = Math.max(aspectX, aspectY, 1);
  const rx = (radiusPx * aspectX) / normAspect;
  const ry = (radiusPx * aspectY) / normAspect;

  const step = !isSliced && shape.smoothing > 55 ? 2 : 1;
  const pts: Point2D[] = [];

  if (isSliced) {
    const sweepRad = (sweep * Math.PI) / 180;
    const stepsCount = Math.max(12, Math.round((sweep / 360) * n));
    // Wedge center vertex
    pts.push({ x: cx, y: cy });
    for (let s = 0; s <= stepsCount; s++) {
      const localAngle = sliceStartRad + (s / stepsCount) * sweepRad;
      const sampleDeg = ((((localAngle * 180) / Math.PI) % 360) + 360) % 360;
      const rNorm = sampleRotatedRadius(shape.radii, 0, -sampleDeg);
      const lx = Math.cos(localAngle) * rNorm * rx;
      const ly = Math.sin(localAngle) * rNorm * ry;
      // Rotate by element rotation
      const rxPt = lx * Math.cos(rotRad) - ly * Math.sin(rotRad);
      const ryPt = lx * Math.sin(rotRad) + ly * Math.cos(rotRad);
      pts.push({ x: cx + rxPt, y: cy + ryPt });
    }
  } else {
    for (let i = 0; i < n; i += step) {
      const theta = (i / n) * Math.PI * 2;
      const rNorm = shape.radii[i];
      const lx = Math.cos(theta) * rNorm * rx;
      const ly = Math.sin(theta) * rNorm * ry;
      const rxPt = lx * Math.cos(rotRad) - ly * Math.sin(rotRad);
      const ryPt = lx * Math.sin(rotRad) + ly * Math.cos(rotRad);
      pts.push({ x: cx + rxPt, y: cy + ryPt });
    }
  }

  if (gridMap && gridMap.enabled) {
    const gridCenter = artboardSize ? artboardSize / 2 : cx;
    const gridHalf = artboardSize ? artboardSize * 0.44 : radiusPx;
    return applyGridConstraintToPoints(pts, gridCenter, gridCenter, gridHalf, gridMap);
  }

  return pts;
}

export function pointsToSvgSubpath(
  pts: Point2D[],
  smoothing: number,
  forceCrispCorners = false
): string {
  const m = pts.length;
  if (m < 3) return '';
  const fmt = (v: number) => v.toFixed(2);

  if (forceCrispCorners || smoothing <= 12) {
    let d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
    for (let i = 1; i < m; i++) {
      d += ` L ${fmt(pts[i].x)} ${fmt(pts[i].y)}`;
    }
    return `${d} Z`;
  }

  const tension = Math.min(1, Math.max(0.15, smoothing / 100)) * 0.28;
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
 * Generates clean SVG path `d` string centered at (cx, cy) with given radiusPx,
 * respecting fraction slices, oval aspect ratio, cutouts, AND optional Grid Map constraint.
 */
export function shapeToSvgPath(
  shape: ShapeDNA,
  cx: number,
  cy: number,
  radiusPx: number,
  rotationDeg = 0,
  gridMap?: GridMapConfig,
  artboardSize?: number
): string {
  const mods = shape.modifiers ?? DEFAULT_SHAPE_MODIFIERS;
  const isSliced = (mods.sweepAngle ?? 360) < 359;
  const outerPts = shapeToPoints(shape, cx, cy, radiusPx, rotationDeg, gridMap, artboardSize);
  const crisp = isSliced || Boolean(gridMap && gridMap.enabled && gridMap.strength >= 60);
  const outer = pointsToSvgSubpath(outerPts, shape.smoothing, crisp);

  if (shape.innerRadii && shape.innerRadii.length > 0 && !isSliced) {
    const innerScale = shape.innerScale ?? 0.45;
    const innerRot = rotationDeg + (shape.innerRotation ?? 0);
    const innerShape: ShapeDNA = {
      ...shape,
      radii: shape.innerRadii,
      innerRadii: undefined,
    };
    const innerPts = shapeToPoints(
      innerShape,
      cx,
      cy,
      radiusPx * innerScale,
      innerRot,
      gridMap,
      artboardSize
    ).reverse();
    const inner = pointsToSvgSubpath(innerPts, shape.smoothing, crisp);
    return `${outer} ${inner}`;
  }

  return outer;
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

export function generateConsistentBatch(
  anchorShape: ShapeDNA,
  partnerPool: ShapeDNA[],
  baseStyle: ElementStyle,
  baseBreeding: BreedingParams,
  config: BatchConfig
): BatchItem[] {
  const rand = mulberry32(config.seed);
  const pool = partnerPool.length > 0 ? partnerPool : getAllPrimitiveShapes();
  const palette = config.palette.length > 0 ? config.palette : [baseStyle.fillColor];
  const intensity = Math.max(0.1, Math.min(1, config.variationIntensity / 100));

  const modePool: BreedMode[] =
    intensity > 0.6
      ? [baseBreeding.mode, 'morph', 'union', 'intersect', 'harmonic', 'symmetry', 'cutout']
      : [baseBreeding.mode, 'morph', 'union', 'cutout'];

  const items: BatchItem[] = [];

  for (let i = 0; i < config.count; i++) {
    const partnerA = i === 0 ? anchorShape : pool[Math.floor(rand() * pool.length)];
    const partnerB = pool[Math.floor(rand() * pool.length)];

    let resultShape: ShapeDNA;

    if (i === 0) {
      resultShape = {
        ...anchorShape,
        id: `batch-shape-${config.seed}-0`,
      };
    } else {
      const mode =
        rand() < 0.45 ? baseBreeding.mode : modePool[Math.floor(rand() * modePool.length)];
      const ratio = Math.round(
        Math.max(15, Math.min(85, baseBreeding.ratio + (rand() - 0.5) * 70 * intensity))
      );
      const rotationB = Math.round(rand() * 12) * 30;
      const symmetryOptions = [0, 3, 4, 5, 6, 8];
      const symmetryFolds =
        baseBreeding.symmetryFolds >= 3 && rand() < 0.7
          ? baseBreeding.symmetryFolds
          : rand() < 0.35 * intensity
          ? symmetryOptions[Math.floor(rand() * symmetryOptions.length)]
          : 0;

      const gen1 = breedShapes(
        anchorShape,
        partnerB,
        {
          mode,
          ratio,
          rotationB,
          smoothing: Math.max(
            0,
            Math.min(100, Math.round(baseBreeding.smoothing + (rand() - 0.5) * 24 * intensity))
          ),
          symmetryFolds,
          innerScale: Math.round(32 + rand() * 34),
        },
        `batch-g1-${config.seed}-${i}`
      );

      if (intensity > 0.4 && rand() < 0.55) {
        resultShape = breedShapes(
          gen1,
          partnerA,
          {
            mode: rand() < 0.5 ? 'morph' : 'cutout',
            ratio: Math.round(25 + rand() * 45),
            rotationB: Math.round(rand() * 8) * 45,
            smoothing: gen1.smoothing,
            symmetryFolds,
            innerScale: Math.round(30 + rand() * 30),
          },
          `batch-shape-${config.seed}-${i}`
        );
      } else {
        resultShape = { ...gen1, id: `batch-shape-${config.seed}-${i}` };
      }
    }

    const fillColor = palette[i % palette.length];
    const gradColor2 = palette[(i + 1) % palette.length];
    const rotation = i === 0 ? 0 : Math.floor(rand() * 8) * 45;

    const itemStyle: ElementStyle = {
      ...baseStyle,
      fillColor,
      gradientColor2: baseStyle.fillType === 'gradient' ? gradColor2 : baseStyle.gradientColor2,
      gradientAngle: (baseStyle.gradientAngle + i * 30) % 360,
    };

    const padded = String(i + 1).padStart(3, '0');
    items.push({
      id: `batch-${config.seed}-${padded}`,
      index: i + 1,
      name: `${config.packName || 'shape'}-${padded}`,
      shape: resultShape,
      style: itemStyle,
      rotation,
      excluded: false,
      seedTag: `G${Math.max(1, resultShape.generation)}`,
    });
  }

  return items;
}

export async function processUploadedAsset(file: File): Promise<UploadedAsset> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load uploaded image file.'));
      el.src = objectUrl;
    });

    const originalWidth = img.naturalWidth || 256;
    const originalHeight = img.naturalHeight || 256;
    const safe = computeSafeWorkingDimensions(originalWidth, originalHeight);

    const workCanvas = document.createElement('canvas');
    workCanvas.width = safe.width;
    workCanvas.height = safe.height;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) throw new Error('Browser 2D canvas context unavailable.');
    workCtx.drawImage(img, 0, 0, safe.width, safe.height);
    const previewUrl = workCanvas.toDataURL('image/png');

    const traceSize = 128;
    const traceCanvas = document.createElement('canvas');
    traceCanvas.width = traceSize;
    traceCanvas.height = traceSize;
    const traceCtx = traceCanvas.getContext('2d');
    if (!traceCtx) throw new Error('Analysis canvas unavailable.');

    const fitScale = Math.min((traceSize * 0.86) / safe.width, (traceSize * 0.86) / safe.height);
    const drawW = safe.width * fitScale;
    const drawH = safe.height * fitScale;
    const offsetX = (traceSize - drawW) / 2;
    const offsetY = (traceSize - drawH) / 2;
    traceCtx.clearRect(0, 0, traceSize, traceSize);
    traceCtx.drawImage(workCanvas, offsetX, offsetY, drawW, drawH);

    const imgData = traceCtx.getImageData(0, 0, traceSize, traceSize).data;

    let transparentCornerCount = 0;
    const corners = [
      [2, 2],
      [traceSize - 3, 2],
      [2, traceSize - 3],
      [traceSize - 3, traceSize - 3],
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    for (const [cx, cy] of corners) {
      const idx = (cy * traceSize + cx) * 4;
      if (imgData[idx + 3] < 40) transparentCornerCount++;
      bgR += imgData[idx];
      bgG += imgData[idx + 1];
      bgB += imgData[idx + 2];
    }
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;
    const useAlpha = transparentCornerCount >= 2;

    const isForeground = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= traceSize || y >= traceSize) return false;
      const idx = (y * traceSize + x) * 4;
      const a = imgData[idx + 3];
      if (useAlpha) return a > 35;
      const dr = imgData[idx] - bgR;
      const dg = imgData[idx + 1] - bgG;
      const db = imgData[idx + 2] - bgB;
      return Math.sqrt(dr * dr + dg * dg + db * db) > 36;
    };

    let sumX = 0;
    let sumY = 0;
    let fgCount = 0;
    for (let y = 0; y < traceSize; y++) {
      for (let x = 0; x < traceSize; x++) {
        if (isForeground(x, y)) {
          sumX += x;
          sumY += y;
          fgCount++;
        }
      }
    }

    const centerX = fgCount > 20 ? sumX / fgCount : traceSize / 2;
    const centerY = fgCount > 20 ? sumY / fgCount : traceSize / 2;
    const maxRay = traceSize * 0.48;

    const rawRadii: number[] = [];
    for (let i = 0; i < CONTOUR_SAMPLES; i++) {
      const theta = (i / CONTOUR_SAMPLES) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      let farthest = 0.25;
      for (let r = maxRay; r >= 4; r -= 1.2) {
        const px = Math.round(centerX + cos * r);
        const py = Math.round(centerY + sin * r);
        if (isForeground(px, py)) {
          farthest = r / maxRay;
          break;
        }
      }
      rawRadii.push(farthest);
    }

    const smoothed = smoothRadiiCircular(rawRadii, 2);
    const normalized = normalizeRadii(smoothed, 0.94);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 18) || 'Uploaded Asset';

    const tracedShape: ShapeDNA = {
      id: `upload-shape-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      generation: 0,
      lineage: `Uploaded: ${cleanName}`,
      radii: normalized,
      smoothing: 45,
      sourceImageUrl: previewUrl,
      modifiers: { ...DEFAULT_SHAPE_MODIFIERS },
    };

    return {
      id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      previewUrl,
      originalWidth,
      originalHeight,
      workingWidth: safe.width,
      workingHeight: safe.height,
      wasDownscaled: safe.wasDownscaled,
      tracedShape,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
