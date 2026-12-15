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
    // Parametric teardrop/petal loop anchored at (0,0) extending along +X
    const u = (1 - Math.cos(t)) * 0.5; // 0..1 along length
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
  // Upper quadratic arc x0 -> x1
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * x0 + 2 * u * t * (mx + nx) + t * t * x1,
      y: u * u * y0 + 2 * u * t * (my + ny) + t * t * y1,
    });
  }
  // Lower quadratic arc x1 -> x0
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

export interface MathCompositionResult {
  parts: ShapePartSpec[];
  radii: number[];
  algorithmTag: string;
}

/**
 * Generates mathematically grounded, multi-part Bauhaus / Neo-Pop / Algorithmic vector compositions
 * from Parent A × Parent B and live breeding parameters.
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
  const parts: ShapePartSpec[] = [];

  // Hybrid silhouette baseline (used by masked modes like stripes & bauhaus)
  const hybridRadii = parentA.radii.map((rA, i) => {
    const rB = samplePolar(parentB.radii, (i / parentA.radii.length) * TAU - rotRad);
    return Number(clamp(rA * (1 - t) + rB * t, 0.14, 0.96).toFixed(4));
  });

  switch (params.mode) {
    case 'bauhaus': {
      const sub = variant % 6;
      if (sub === 0) {
        // Split-tile medallion (e.g., Yellow/Blue split square with inverted split Parent A/B core)
        const s = 0.9;
        parts.push({
          points: makeRectPts(-s, -s, 0, s),
          closed: true,
          smoothing: 0,
          colorSlot: 1,
          renderMode: 'fill',
        });
        parts.push({
          points: makeRectPts(0, -s, s, s),
          closed: true,
          smoothing: 0,
          colorSlot: 0,
          renderMode: 'fill',
        });
        // Left half of Parent A/B core
        const coreR = 0.56 + t * 0.2;
        const leftCore = makeArcWedgePts(0, 0, coreR, Math.PI / 2, (3 * Math.PI) / 2, 24);
        const rightCore = makeArcWedgePts(0, 0, coreR, -Math.PI / 2, Math.PI / 2, 24);
        parts.push({
          points: rotatePts(leftCore, rotRad * 0.25),
          closed: true,
          smoothing: 18,
          colorSlot: 0,
          renderMode: 'fill',
        });
        parts.push({
          points: rotatePts(rightCore, rotRad * 0.25),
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
      } else if (sub === 1) {
        // 2x2 Diagonal Bauhaus Quilt (Row 1 Col 5 style)
        const s = 0.9;
        const quads: [number, number][] = [
          [-s, -s],
          [0, -s],
          [-s, 0],
          [0, 0],
        ];
        quads.forEach(([qx, qy], qIdx) => {
          const flipDiag = (qIdx + Math.round(params.rotationB / 90)) % 2 === 0;
          const tri1 = flipDiag
            ? [
                { x: qx, y: qy },
                { x: qx + s, y: qy },
                { x: qx, y: qy + s },
              ]
            : [
                { x: qx, y: qy },
                { x: qx + s, y: qy },
                { x: qx + s, y: qy + s },
              ];
          const tri2 = flipDiag
            ? [
                { x: qx + s, y: qy },
                { x: qx + s, y: qy + s },
                { x: qx, y: qy + s },
              ]
            : [
                { x: qx, y: qy },
                { x: qx + s, y: qy + s },
                { x: qx, y: qy + s },
              ];
          parts.push({
            points: tri1,
            closed: true,
            smoothing: 0,
            colorSlot: (qIdx * 2) % 5,
            renderMode: 'fill',
          });
          parts.push({
            points: tri2,
            closed: true,
            smoothing: 0,
            colorSlot: (qIdx * 2 + 1) % 5,
            renderMode: 'fill',
          });
        });
        if (t > 0.35) {
          parts.push({
            points: makeParentPolyPts(parentB.radii, 0, 0, 0.36 * t + 0.14, 0.36 * t + 0.14, rotRad, 36),
            closed: true,
            smoothing: smooth * 0.4,
            colorSlot: 4,
            renderMode: 'fill',
          });
        }
      } else if (sub === 2) {
        // 2x2 Rotating Quarter-Circle Mosaic (Row 6 Col 6 & Col 7 style)
        const s = 0.88;
        const cells = [
          { x: -s, y: -s, cx: 0, cy: 0, a0: Math.PI, a1: (3 * Math.PI) / 2, slot: 0 },
          { x: 0, y: -s, cx: 0, cy: 0, a0: -Math.PI / 2, a1: 0, slot: 2 },
          { x: -s, y: 0, cx: 0, cy: 0, a0: Math.PI / 2, a1: Math.PI, slot: 1 },
          { x: 0, y: 0, cx: 0, cy: 0, a0: 0, a1: Math.PI / 2, slot: 3 },
        ];
        const rotStep = Math.round(params.rotationB / 90);
        cells.forEach((cell, idx) => {
          const modeType = (idx + rotStep) % 4;
          let originX = cell.x;
          let originY = cell.y;
          let startA = 0;
          if (modeType === 0) {
            originX = cell.x;
            originY = cell.y;
            startA = 0;
          } else if (modeType === 1) {
            originX = cell.x + s;
            originY = cell.y;
            startA = Math.PI / 2;
          } else if (modeType === 2) {
            originX = cell.x + s;
            originY = cell.y + s;
            startA = Math.PI;
          } else {
            originX = cell.x;
            originY = cell.y + s;
            startA = (3 * Math.PI) / 2;
          }
          parts.push({
            points: makeArcWedgePts(originX, originY, s, startA, startA + Math.PI / 2, 18),
            closed: true,
            smoothing: 10,
            colorSlot: cell.slot,
            renderMode: 'fill',
          });
        });
      } else if (sub === 3) {
        // Modular NxN Color Checkerboard + Parent B Inlays (Row 5 Col 5 & Row 13 Col 9)
        const gridN = clamp(Math.round(order / 2.5) + 1, 2, 4);
        const s = 0.88;
        const cell = (s * 2) / gridN;
        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const x0 = -s + gx * cell;
            const y0 = -s + gy * cell;
            const slot = (gx * 2 + gy * 3 + Math.round(params.rotationB / 45)) % 5;
            parts.push({
              points: makeRectPts(x0, y0, x0 + cell, y0 + cell),
              closed: true,
              smoothing: 0,
              colorSlot: slot,
              renderMode: 'fill',
            });
            if ((gx + gy) % 2 === 0 && t > 0.35) {
              parts.push({
                points: makeParentPolyPts(
                  parentB.radii,
                  x0 + cell / 2,
                  y0 + cell / 2,
                  cell * 0.34,
                  cell * 0.34,
                  rotRad,
                  24
                ),
                closed: true,
                smoothing: smooth * 0.5,
                colorSlot: (slot + 2) % 5,
                renderMode: 'fill',
              });
            }
          }
        }
      } else if (sub === 4) {
        // Four-Facet Envelope / Hourglass Split Square (Row 5 Col 10 & Row 8 Col 5)
        const s = 0.9;
        const center = { x: 0, y: 0 };
        const tl = { x: -s, y: -s };
        const tr = { x: s, y: -s };
        const br = { x: s, y: s };
        const bl = { x: -s, y: s };
        parts.push({ points: [tl, tr, center], closed: true, smoothing: 0, colorSlot: 0, renderMode: 'fill' });
        parts.push({ points: [tr, br, center], closed: true, smoothing: 0, colorSlot: 3, renderMode: 'fill' });
        parts.push({ points: [br, bl, center], closed: true, smoothing: 0, colorSlot: 2, renderMode: 'fill' });
        parts.push({ points: [bl, tl, center], closed: true, smoothing: 0, colorSlot: 1, renderMode: 'fill' });
        parts.push({
          points: makeParentPolyPts(parentA.radii, 0, 0, 0.38 + t * 0.16, 0.38 + t * 0.16, rotRad, 36),
          closed: true,
          smoothing: smooth * 0.5,
          colorSlot: 4,
          renderMode: 'fill',
        });
      } else {
        // 4-Lobe Negative-Space Star Window (Row 2 Col 4 & Row 9 Col 5)
        const s = 0.88;
        parts.push({
          points: makeRectPts(-s, -s, s, s),
          closed: true,
          smoothing: 0,
          colorSlot: 2,
          renderMode: 'fill',
        });
        const r = s * 0.5;
        const corners = [
          [-r, -r],
          [r, -r],
          [r, r],
          [-r, r],
        ];
        corners.forEach(([cx, cy], idx) => {
          parts.push({
            points: makeParentPolyPts(
              parentA.radii,
              cx,
              cy,
              r * (0.94 - t * 0.12),
              r * (0.94 - t * 0.12),
              rotRad + idx * (Math.PI / 2),
              32
            ),
            closed: true,
            smoothing: 60,
            colorSlot: idx % 2 === 0 ? 1 : 0,
            renderMode: 'fill',
          });
        });
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.32, 0.32, rotRad, 28),
          closed: true,
          smoothing: 15,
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
      const petals = clamp(order, 3, 12);
      const sub = variant % 5;

      if (sub === 0) {
        // Multi-Color Layered Blossom (Row 2 Col 6 & Row 10 Col 9 style)
        const orbitR = 0.44 + (1 - innerFrac) * 0.14;
        const petalR = clamp((TAU * orbitR) / (petals * 1.65), 0.18, 0.44);
        for (let i = 0; i < petals; i++) {
          const a = (i / petals) * TAU + rotRad;
          parts.push({
            points: makeParentPolyPts(
              parentA.radii,
              Math.cos(a) * orbitR,
              Math.sin(a) * orbitR,
              petalR,
              petalR,
              a,
              28
            ),
            closed: true,
            smoothing: 70,
            colorSlot: i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : i % 4 === 2 ? 3 : 2,
            renderMode: 'fill',
          });
        }
        // Contrasting outer ring core + inner Parent B center
        parts.push({
          points: makeCirclePts(0, 0, innerFrac * 0.72, innerFrac * 0.72, 32),
          closed: true,
          smoothing: 80,
          colorSlot: 1,
          renderMode: 'fill',
        });
        parts.push({
          points: makeParentPolyPts(
            parentB.radii,
            0,
            0,
            innerFrac * 0.46,
            innerFrac * 0.46,
            rotRad,
            32
          ),
          closed: true,
          smoothing: smooth * 0.6,
          colorSlot: 2,
          renderMode: 'fill',
        });
      } else if (sub === 1) {
        // Curved Pinwheel Blades (Row 1 Col 6, Row 4 Col 4, Row 11 Col 1 style)
        const blades = clamp(petals, 3, 10);
        const sweep = 0.45 + t * 0.4;
        for (let i = 0; i < blades; i++) {
          const a = (i / blades) * TAU + rotRad;
          parts.push({
            points: makePetalPts(0, 0, 0.9, clamp(0.95 / Math.sqrt(blades), 0.18, 0.42), a, sweep),
            closed: true,
            smoothing: 75,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.24, 0.24, rotRad, 28),
          closed: true,
          smoothing: 50,
          colorSlot: 1,
          renderMode: 'fill',
        });
      } else if (sub === 2) {
        // Radiating Daisy Rays (Row 4 Col 6, Row 8 Col 3, Row 11 Col 7)
        const rays = clamp(Math.max(6, petals), 6, 12);
        const rayW = clamp(0.58 / rays + 0.06, 0.08, 0.18);
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * TAU + rotRad;
          parts.push({
            points: makePetalPts(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.78, rayW, a, 0),
            closed: true,
            smoothing: 70,
            colorSlot: i % 2 === 0 ? 2 : 3,
            renderMode: 'fill',
          });
        }
        parts.push({
          points: makeParentPolyPts(
            parentB.radii,
            0,
            0,
            innerFrac * 0.56,
            innerFrac * 0.56,
            rotRad,
            32
          ),
          closed: true,
          smoothing: 60,
          colorSlot: 1,
          renderMode: 'fill',
        });
      } else if (sub === 3) {
        // Interleaved Star-Flower (Row 8 Col 4 & Row 10 Col 3)
        const count = clamp(petals, 4, 10);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + rotRad;
          parts.push({
            points: makeVesicaPts(0, 0, Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0.34),
            closed: true,
            smoothing: 35,
            colorSlot: i % 2 === 0 ? 0 : 3,
            renderMode: 'fill',
          });
        }
        for (let i = 0; i < count; i++) {
          const a = ((i + 0.5) / count) * TAU + rotRad;
          parts.push({
            points: makeVesicaPts(0, 0, Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.28),
            closed: true,
            smoothing: 35,
            colorSlot: 1,
            renderMode: 'fill',
          });
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.28, 0.28, rotRad, 28),
          closed: true,
          smoothing: 40,
          colorSlot: 2,
          renderMode: 'fill',
        });
      } else {
        // Clover Quad / Geometric Medallion (Row 2 Col 3, Row 9 Col 2)
        const count = clamp(Math.min(6, Math.max(3, petals)), 3, 6);
        const orbit = 0.44;
        const lobeR = count === 3 ? 0.48 : count === 4 ? 0.44 : 0.36;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + rotRad + Math.PI / 4;
          parts.push({
            points: makeParentPolyPts(
              parentA.radii,
              Math.cos(a) * orbit,
              Math.sin(a) * orbit,
              lobeR,
              lobeR,
              a,
              32
            ),
            closed: true,
            smoothing: 75,
            colorSlot: i % 4,
            renderMode: 'fill',
          });
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.26, 0.26, rotRad, 24),
          closed: true,
          smoothing: 30,
          colorSlot: 4,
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
      const sub = variant % 4;
      if (sub === 0) {
        // 4-Corner Concentric Arc Frame (Row 1 Col 7, Row 8 Col 8, Row 10 Col 8!)
        const s = 0.88;
        const rings = clamp(Math.round(order / 3), 1, 3);
        const corners = [
          { cx: -s, cy: -s, a0: 0, a1: Math.PI / 2 },
          { cx: s, cy: -s, a0: Math.PI / 2, a1: Math.PI },
          { cx: s, cy: s, a0: Math.PI, a1: (3 * Math.PI) / 2 },
          { cx: -s, cy: s, a0: (3 * Math.PI) / 2, a1: TAU },
        ];
        for (let rIdx = 0; rIdx < rings; rIdx++) {
          const rad = s * (0.42 + (rIdx / Math.max(1, rings)) * 0.46);
          corners.forEach((c, cIdx) => {
            parts.push({
              points: makeArcRibbonPts(c.cx, c.cy, rad, c.a0, c.a1, 20),
              closed: false,
              smoothing: 60,
              colorSlot: (rIdx + cIdx) % 2 === 0 ? 0 : 2,
              renderMode: 'stroke',
              strokeRatio: clamp(0.16 / Math.sqrt(rings), 0.06, 0.16),
            });
          });
        }
        if (t > 0.25) {
          parts.push({
            points: makeParentPolyPts(
              parentB.radii,
              0,
              0,
              0.24 + t * 0.16,
              0.24 + t * 0.16,
              rotRad,
              32
            ),
            closed: true,
            smoothing: smooth * 0.5,
            colorSlot: 1,
            renderMode: 'fill',
          });
        }
      } else if (sub === 1) {
        // Interlocking Vesica Petal Tile (Row 1 Col 9 & Row 10 Col 4!)
        const gridN = order >= 8 ? 2 : 2;
        const s = 0.88;
        const step = (s * 2) / gridN;
        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const x0 = -s + gx * step;
            const y0 = -s + gy * step;
            const x1 = x0 + step;
            const y1 = y0 + step;
            const mx = (x0 + x1) / 2;
            const my = (y0 + y1) / 2;
            const corners = [
              [x0, y0],
              [x1, y0],
              [x1, y1],
              [x0, y1],
            ];
            corners.forEach(([cx, cy], cIdx) => {
              parts.push({
                points: makeVesicaPts(cx, cy, mx, my, 0.46),
                closed: true,
                smoothing: 65,
                colorSlot: (gx + gy + cIdx) % 3 === 0 ? 0 : (gx + gy + cIdx) % 3 === 1 ? 1 : 2,
                renderMode: 'fill',
              });
            });
          }
        }
      } else if (sub === 2) {
        // Diamond Checker Lattice (Row 1 Col 2 style)
        const nGrid = clamp(Math.round(order / 3) + 1, 2, 4);
        const s = 0.88;
        const cell = (s * 2) / nGrid;
        for (let gy = 0; gy < nGrid; gy++) {
          for (let gx = 0; gx < nGrid; gx++) {
            const cx = -s + (gx + 0.5) * cell;
            const cy = -s + (gy + 0.5) * cell;
            if ((gx + gy) % 2 === 0 || t > 0.65) {
              parts.push({
                points: makeParentPolyPts(
                  (gx + gy) % 2 === 0 ? parentA.radii : parentB.radii,
                  cx,
                  cy,
                  cell * 0.48,
                  cell * 0.48,
                  rotRad + Math.PI / 4,
                  24
                ),
                closed: true,
                smoothing: smooth * 0.3,
                colorSlot: (gx + gy) % 2 === 0 ? 1 : 0,
                renderMode: 'fill',
              });
            }
          }
        }
      } else {
        // Opposing Double Arch Bands (Row 6 Col 4 style)
        const bands = clamp(Math.round(order / 2), 2, 5);
        for (let b = 0; b < bands; b++) {
          const r = 0.28 + (b / Math.max(1, bands - 1)) * 0.54;
          parts.push({
            points: rotatePts(makeArcRibbonPts(0, -0.92, r, 0.12 * Math.PI, 0.88 * Math.PI, 24), rotRad),
            closed: false,
            smoothing: 70,
            colorSlot: b % 2 === 0 ? 2 : 0,
            renderMode: 'stroke',
            strokeRatio: clamp(0.18 / bands + 0.03, 0.04, 0.11),
          });
          parts.push({
            points: rotatePts(makeArcRibbonPts(0, 0.92, r, 1.12 * Math.PI, 1.88 * Math.PI, 24), rotRad),
            closed: false,
            smoothing: 70,
            colorSlot: b % 2 === 0 ? 2 : 1,
            renderMode: 'stroke',
            strokeRatio: clamp(0.18 / bands + 0.03, 0.04, 0.11),
          });
        }
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Truchet Arcs',
      };
    }

    case 'superformula': {
      // Exact Gielis Superformula: r(θ) = (|cos(mθ/4)/a|^n2 + |sin(mθ/4)/b|^n3)^(-1/n1)
      const m = clamp(order, 3, 12);
      const presets = [
        { n1: 0.45, n2: 1.7, n3: 1.7 }, // Lush botanical blossom
        { n1: 0.25, n2: 0.65, n3: 0.65 }, // Crisp concave astroid star
        { n1: 1.4, n2: 0.4, n3: 0.4 }, // Pinched geometric emblem
        { n1: 2.2, n2: 6.0, n3: 6.0 }, // Scalloped badge medallion
        { n1: 0.35, n2: 1.0, n3: 2.8 }, // Asymmetric organic orchid
        { n1: 0.8, n2: 0.8, n3: 0.8 }, // Architectural diamond-star
      ];
      const cfg = presets[variant % presets.length];
      const n1 = cfg.n1 * (0.7 + t * 0.8);
      const n2 = cfg.n2;
      const n3 = cfg.n3;

      const evalSuper = (theta: number, mVal: number) => {
        const part1 = Math.pow(Math.abs(Math.cos((mVal * theta) / 4)), n2);
        const part2 = Math.pow(Math.abs(Math.sin((mVal * theta) / 4)), n3);
        const sum = part1 + part2;
        return sum > 1e-6 ? Math.pow(sum, -1 / Math.max(0.15, n1)) : 1;
      };

      const samples = 96;
      const rawSuper: number[] = [];
      let maxS = 0.01;
      for (let i = 0; i < samples; i++) {
        const th = (i / samples) * TAU;
        const rSup = evalSuper(th, m);
        const rA = samplePolar(parentA.radii, th);
        const rB = samplePolar(parentB.radii, th - rotRad);
        const blended = rSup * (0.68 + 0.32 * (rA * (1 - t) + rB * t));
        rawSuper.push(blended);
        if (blended > maxS) maxS = blended;
      }

      const outerPts: ShapePartPoint[] = rawSuper.map((r, i) => {
        const th = (i / samples) * TAU;
        const nr = (r / maxS) * 0.94;
        return { x: Math.cos(th) * nr, y: Math.sin(th) * nr };
      });

      parts.push({
        points: outerPts,
        closed: true,
        smoothing: smooth,
        colorSlot: 0,
        renderMode: 'fill',
      });

      // Secondary rotated harmonic layer
      const midPts = rotatePts(
        outerPts.map((p) => ({ x: p.x * (innerFrac * 0.92), y: p.y * (innerFrac * 0.92) })),
        Math.PI / m + rotRad * 0.35
      );
      parts.push({
        points: midPts,
        closed: true,
        smoothing: smooth,
        colorSlot: 3,
        renderMode: 'fill',
      });

      // Contrasting Parent B inner core
      parts.push({
        points: makeParentPolyPts(
          parentB.radii,
          0,
          0,
          innerFrac * 0.48,
          innerFrac * 0.48,
          rotRad,
          36
        ),
        closed: true,
        smoothing: smooth * 0.6,
        colorSlot: 1,
        renderMode: 'fill',
      });

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Superformula',
      };
    }

    case 'spirograph': {
      // Exact Hypotrochoid / Epitrochoid & Rhodonea Rose Curves
      const sub = variant % 3;
      const k = clamp(order, 3, 10);

      if (sub === 0) {
        // Interlocking Ribbon Loop (Row 5 Col 1 style!)
        const R = 1.0;
        const r = R / k;
        const d = r * (0.8 + t * 1.4);
        const steps = 120;
        const loopPts: ShapePartPoint[] = [];
        let maxR = 0.01;
        for (let i = 0; i < steps; i++) {
          const th = (i / steps) * TAU;
          const x = (R - r) * Math.cos(th) + d * Math.cos(((R - r) / r) * th);
          const y = (R - r) * Math.sin(th) - d * Math.sin(((R - r) / r) * th);
          maxR = Math.max(maxR, Math.hypot(x, y));
          loopPts.push({ x, y });
        }
        const normLoop = loopPts.map((p) => ({ x: (p.x / maxR) * 0.9, y: (p.y / maxR) * 0.9 }));

        parts.push({
          points: normLoop,
          closed: true,
          smoothing: 80,
          colorSlot: 3,
          renderMode: 'stroke',
          strokeRatio: 0.09,
        });
        parts.push({
          points: rotatePts(normLoop, Math.PI / k + rotRad * 0.5),
          closed: true,
          smoothing: 80,
          colorSlot: 0,
          renderMode: 'stroke',
          strokeRatio: 0.075,
        });
      } else if (sub === 1) {
        // Rhodonea Rose Petal Layers (r = cos(kθ))
        const steps = 120;
        const roseOuter: ShapePartPoint[] = [];
        for (let i = 0; i < steps; i++) {
          const th = (i / steps) * TAU;
          const rParent = samplePolar(parentA.radii, th);
          const rose = 0.45 + 0.55 * Math.abs(Math.cos((k * th) / 2));
          const rad = rose * (0.72 + 0.24 * rParent);
          roseOuter.push({ x: Math.cos(th) * rad, y: Math.sin(th) * rad });
        }
        parts.push({
          points: roseOuter,
          closed: true,
          smoothing: 85,
          colorSlot: 0,
          renderMode: 'fill',
        });
        parts.push({
          points: rotatePts(
            roseOuter.map((p) => ({ x: p.x * 0.72, y: p.y * 0.72 })),
            Math.PI / k + rotRad
          ),
          closed: true,
          smoothing: 85,
          colorSlot: 3,
          renderMode: 'fill',
        });
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, innerFrac * 0.55, innerFrac * 0.55, rotRad, 32),
          closed: true,
          smoothing: 60,
          colorSlot: 1,
          renderMode: 'fill',
        });
      } else {
        // Epitrochoid Scalloped Medallion Ring (Row 1 Col 3 & Row 13 Col 4 style!)
        const steps = 120;
        const outerRing: ShapePartPoint[] = [];
        const innerRing: ShapePartPoint[] = [];
        for (let i = 0; i < steps; i++) {
          const th = (i / steps) * TAU;
          const wave = 0.8 + 0.14 * Math.cos(k * th);
          outerRing.push({ x: Math.cos(th) * wave, y: Math.sin(th) * wave });
          const innerR = (0.34 + innerFrac * 0.25) * samplePolar(parentB.radii, th - rotRad);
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
        parts.push({
          points: makeCirclePts(0, 0, innerFrac * 0.36, innerFrac * 0.36, 28),
          closed: true,
          smoothing: 80,
          colorSlot: 1,
          renderMode: 'fill',
        });
      }

      return {
        parts,
        radii: computeEnvelopeRadiiFromParts(parts, hybridRadii),
        algorithmTag: 'Spirograph',
      };
    }

    case 'vortex': {
      // Recursive Nested Vortex / Concentric Echoes (Row 7 Col 9, Row 2 Col 7-8, Row 5 Col 3-4)
      const count = clamp(order, 3, 10);
      const sub = variant % 3;

      if (sub === 0) {
        // Kinetic Twisted Wireframe Vortex (Row 7 Col 9!)
        const twistStep = ((10 + t * 24) * Math.PI) / 180;
        for (let i = 0; i < count; i++) {
          const frac = 1 - (i / count) * 0.78;
          const ang = i * twistStep + rotRad * 0.25;
          parts.push({
            points: makeParentPolyPts(hybridRadii, 0, 0, frac * 0.94, frac * 0.94, ang, 48),
            closed: true,
            smoothing: smooth * 0.35,
            colorSlot: i % 2 === 0 ? 0 : 1,
            renderMode: 'stroke',
            strokeRatio: clamp(0.065 - i * 0.003, 0.025, 0.065),
          });
        }
      } else if (sub === 1) {
        // Bold Concentric Bullseye / Target Bands (Row 2 Col 7-8 & Row 8 Col 6!)
        const rings = clamp(Math.min(6, count), 3, 6);
        for (let i = 0; i < rings; i++) {
          const frac = 1 - (i / rings) * 0.82;
          const srcRadii = i % 2 === 0 ? parentA.radii : parentB.radii;
          parts.push({
            points: makeParentPolyPts(srcRadii, 0, 0, frac * 0.94, frac * 0.94, rotRad * (i % 2), 48),
            closed: true,
            smoothing: smooth,
            colorSlot: i % 4,
            renderMode: 'fill',
          });
        }
      } else {
        // Offset Nautilus / Stacked Coil Echoes (Row 5 Col 4 & Row 7 Col 5!)
        const rings = clamp(count, 4, 8);
        for (let i = 0; i < rings; i++) {
          const frac = 1 - (i / rings) * 0.58;
          const shiftAngle = rotRad + i * 0.35;
          const offset = (i / rings) * 0.32;
          parts.push({
            points: makeParentPolyPts(
              hybridRadii,
              Math.cos(shiftAngle) * offset,
              Math.sin(shiftAngle) * offset,
              frac * 0.72,
              frac * 0.72 * (0.72 + t * 0.28),
              rotRad * 0.2,
              44
            ),
            closed: true,
            smoothing: smooth,
            colorSlot: i % 3 === 0 ? 2 : i % 3 === 1 ? 3 : 0,
            renderMode: 'stroke',
            strokeRatio: 0.045,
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
      // Vogel Botanical Golden-Angle Spiral & Modular Dot Matrices (Row 1 Col 8, Row 2 Col 2, Row 4 Col 10)
      const sub = variant % 3;

      if (sub === 0) {
        // Vogel's Golden-Angle Phyllotaxis Spiral (137.508°)
        const total = clamp(order * 4, 12, 42);
        const baseDotR = clamp(0.24 / Math.sqrt(total / 8), 0.06, 0.16);
        for (let k = 1; k <= total; k++) {
          const rNorm = Math.sqrt(k / total) * 0.86;
          const theta = k * GOLDEN_ANGLE + rotRad;
          const env = samplePolar(parentA.radii, theta);
          const px = Math.cos(theta) * rNorm * (0.72 + 0.28 * env);
          const py = Math.sin(theta) * rNorm * (0.72 + 0.28 * env);
          const dotSize = baseDotR * (0.65 + (k / total) * 0.65);
          parts.push({
            points: makeParentPolyPts(parentB.radii, px, py, dotSize, dotSize, theta, 18),
            closed: true,
            smoothing: smooth * 0.6,
            colorSlot: k % 5,
            renderMode: 'fill',
          });
        }
      } else if (sub === 1) {
        // Architectural Halftone Dot Matrix shaped by Parent A (Row 1 Col 8!)
        const gridN = clamp(Math.round(order * 0.65) + 2, 4, 7);
        const span = 1.68;
        const step = span / (gridN - 1);
        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const x = -span / 2 + gx * step;
            const y = -span / 2 + gy * step;
            const dist = Math.hypot(x, y);
            const theta = Math.atan2(y, x);
            const limit = samplePolar(parentA.radii, theta) * 1.1;
            if (dist <= limit) {
              const falloff = clamp(1 - (dist / Math.max(0.2, limit)) * (0.55 - t * 0.4), 0.42, 1);
              const r = step * 0.38 * falloff;
              parts.push({
                points: makeParentPolyPts(parentB.radii, x, y, r, r, rotRad, 18),
                closed: true,
                smoothing: 70,
                colorSlot: (gx + gy) % 3 === 0 ? 0 : (gx + gy) % 3 === 1 ? 1 : 2,
                renderMode: 'fill',
              });
            }
          }
        }
      } else {
        // Radiating Sunburst Star-Spokes (Row 2 Col 2!)
        const spokes = clamp(order * 2, 8, 20);
        for (let i = 0; i < spokes; i++) {
          const a = (i / spokes) * TAU + rotRad;
          const len = i % 2 === 0 ? 0.94 : 0.66 + t * 0.24;
          parts.push({
            points: [
              { x: 0, y: 0 },
              { x: Math.cos(a) * len, y: Math.sin(a) * len },
            ],
            closed: false,
            smoothing: 0,
            colorSlot: i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2,
            renderMode: 'stroke',
            strokeRatio: clamp(0.14 / Math.sqrt(spokes / 4), 0.045, 0.09),
          });
        }
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, 0, 0.22, 0.22, rotRad, 24),
          closed: true,
          smoothing: 50,
          colorSlot: 3,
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
      // Optical Stripes, Sunburst Wedges & Concentric Rainbow Arches (Row 3 Col 9, Row 5 Col 9, Row 6 Col 5, Row 13 Col 2-3)
      const sub = variant % 3;

      if (sub === 0) {
        // Concentric Rainbow / Doorway Arches (Row 3 Col 9 & Row 14 Col 6!)
        const arches = clamp(order, 3, 7);
        for (let i = 0; i < arches; i++) {
          const r = 0.22 + (i / Math.max(1, arches - 1)) * 0.68;
          const archPts: ShapePartPoint[] = [{ x: -r, y: 0.86 }];
          const arcSteps = 22;
          for (let s = 0; s <= arcSteps; s++) {
            const a = Math.PI + (s / arcSteps) * Math.PI; // PI -> 2PI (top semicircle)
            archPts.push({ x: Math.cos(a) * r, y: -0.05 + Math.sin(a) * r });
          }
          archPts.push({ x: r, y: 0.86 });
          parts.push({
            points: rotatePts(archPts, rotRad * 0.25),
            closed: false,
            smoothing: 45,
            colorSlot: i % 4 === 0 ? 2 : i % 4 === 1 ? 1 : i % 4 === 2 ? 0 : 4,
            renderMode: 'stroke',
            strokeRatio: clamp(0.32 / arches, 0.045, 0.1),
          });
        }
      } else if (sub === 1) {
        // Parallel Bold Stripes Clipped Inside Bred Parent A × B Silhouette (Row 5 Col 9 & Row 6 Col 5!)
        const bandCount = clamp(order + 2, 4, 12);
        const span = 2.4;
        const bandW = span / bandCount;
        // Background fill in silhouette
        parts.push({
          points: makeParentPolyPts(hybridRadii, 0, 0, 0.94, 0.94, 0, 60),
          closed: true,
          smoothing: smooth,
          colorSlot: 1,
          renderMode: 'fill',
        });
        for (let b = 0; b < bandCount; b += 2) {
          const x0 = -span / 2 + b * bandW;
          const x1 = x0 + bandW * (0.45 + t * 0.35);
          parts.push({
            points: rotatePts(makeRectPts(x0, -1.4, x1, 1.4), rotRad),
            closed: true,
            smoothing: 0,
            colorSlot: (b / 2) % 2 === 0 ? 0 : 2,
            renderMode: 'fill',
            clipToOuter: true,
          });
        }
      } else {
        // Optical Sunburst Ray Wedges Clipped Inside Parent A Silhouette (Row 13 Col 2 & Col 3!)
        const wedges = clamp(order * 2, 8, 20);
        parts.push({
          points: makeParentPolyPts(hybridRadii, 0, 0, 0.94, 0.94, 0, 60),
          closed: true,
          smoothing: smooth,
          colorSlot: 1,
          renderMode: 'fill',
        });
        for (let w = 0; w < wedges; w++) {
          if (w % 2 === 1) continue;
          const a0 = (w / wedges) * TAU + rotRad;
          const a1 = ((w + 1) / wedges) * TAU + rotRad;
          parts.push({
            points: makeArcWedgePts(0, 0, 1.45, a0, a1, 4),
            closed: true,
            smoothing: 0,
            colorSlot: (w / 2) % 3 === 0 ? 2 : (w / 2) % 3 === 1 ? 3 : 0,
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
      // Stacked Geometric Totems & Bilateral Botanical Symmetry (Row 8 Col 1-2, Row 14 Col 5 & 10)
      const sub = variant % 3;

      if (sub === 0) {
        // Vertical Stacked Semi-Circle & Bowl Totem (Row 7 Col 1, Row 8 Col 1, Row 14 Col 10!)
        const tiers = clamp(Math.round(order / 2) + 1, 3, 5);
        const h = 1.76 / tiers;
        for (let i = 0; i < tiers; i++) {
          const cy = -0.88 + (i + 0.5) * h;
          const flip = (i + Math.round(params.rotationB / 90)) % 2 === 0;
          const wR = clamp(h * (0.95 - (i % 2) * 0.08 + t * 0.15), 0.28, 0.72);
          const pts = flip
            ? makeArcWedgePts(0, cy + h * 0.45, wR, Math.PI, TAU, 20)
            : makeArcWedgePts(0, cy - h * 0.45, wR, 0, Math.PI, 20);
          parts.push({
            points: pts,
            closed: true,
            smoothing: 25,
            colorSlot: i % 5,
            renderMode: 'fill',
          });
        }
      } else if (sub === 1) {
        // Twin Stacked Columns of Domes/Triangles (Row 8 Col 2 & Col 9!)
        const rows = clamp(Math.round(order / 2), 2, 4);
        const rowH = 1.72 / rows;
        const colOffsets = [-0.42, 0.42];
        for (let r = 0; r < rows; r++) {
          const cy = -0.86 + (r + 0.5) * rowH;
          colOffsets.forEach((cx, cIdx) => {
            const pts =
              (r + cIdx) % 2 === 0
                ? makeArcWedgePts(cx, cy + rowH * 0.46, 0.42, Math.PI, TAU, 16)
                : [
                    { x: cx, y: cy - rowH * 0.48 },
                    { x: cx + 0.42, y: cy + rowH * 0.46 },
                    { x: cx - 0.42, y: cy + rowH * 0.46 },
                  ];
            parts.push({
              points: pts,
              closed: true,
              smoothing: 18,
              colorSlot: (r + cIdx) % 4,
              renderMode: 'fill',
            });
          });
        }
      } else {
        // Bilateral Botanical / Butterfly Symmetry (Row 2 Col 5, Row 3 Col 6, Row 14 Col 5!)
        const pairs = clamp(Math.round(order / 2), 2, 4);
        // Central stem
        parts.push({
          points: [
            { x: 0, y: -0.42 },
            { x: 0, y: 0.88 },
          ],
          closed: false,
          smoothing: 0,
          colorSlot: 4,
          renderMode: 'stroke',
          strokeRatio: 0.08,
        });
        for (let p = 0; p < pairs; p++) {
          const py = -0.05 + (p / Math.max(1, pairs - 1)) * 0.68;
          const leafLen = 0.66 - p * 0.06;
          const leafW = 0.22;
          parts.push({
            points: makePetalPts(0, py, leafLen, leafW, -0.45 - t * 0.25, 0.15),
            closed: true,
            smoothing: 70,
            colorSlot: p % 2 === 0 ? 4 : 0,
            renderMode: 'fill',
          });
          parts.push({
            points: makePetalPts(0, py, leafLen, leafW, Math.PI + 0.45 + t * 0.25, -0.15),
            closed: true,
            smoothing: 70,
            colorSlot: p % 2 === 0 ? 4 : 0,
            renderMode: 'fill',
          });
        }
        // Top flower/crown derived from Parent A × Parent B
        parts.push({
          points: makeParentPolyPts(parentA.radii, 0, -0.48, 0.42, 0.42, rotRad, 36),
          closed: true,
          smoothing: 70,
          colorSlot: 3,
          renderMode: 'fill',
        });
        parts.push({
          points: makeParentPolyPts(parentB.radii, 0, -0.48, 0.2, 0.2, rotRad, 24),
          closed: true,
          smoothing: 60,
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
      // Exact Lissajous Harmonic Curves: x = sin(a*t + δ), y = sin(b*t)
      const ratios: [number, number][] = [
        [2, 3],
        [3, 4],
        [3, 5],
        [4, 5],
        [1, 2],
        [2, 5],
      ];
      const [aFreq, bFreq] = ratios[(order + variant) % ratios.length];
      const delta = (Math.PI / 2) * (0.4 + t * 0.8) + rotRad * 0.5;
      const steps = 128;
      const curve1: ShapePartPoint[] = [];
      const curve2: ShapePartPoint[] = [];
      for (let i = 0; i < steps; i++) {
        const u = (i / steps) * TAU;
        curve1.push({
          x: Math.sin(aFreq * u + delta) * 0.86,
          y: Math.sin(bFreq * u) * 0.86,
        });
        curve2.push({
          x: Math.sin(aFreq * u + delta + Math.PI / 4) * 0.68,
          y: Math.sin(bFreq * u + Math.PI / 6) * 0.68,
        });
      }

      parts.push({
        points: curve1,
        closed: true,
        smoothing: 85,
        colorSlot: 0,
        renderMode: 'stroke',
        strokeRatio: 0.085,
      });
      parts.push({
        points: curve2,
        closed: true,
        smoothing: 85,
        colorSlot: 3,
        renderMode: 'stroke',
        strokeRatio: 0.065,
      });
      parts.push({
        points: makeParentPolyPts(parentB.radii, 0, 0, 0.22, 0.22, rotRad, 28),
        closed: true,
        smoothing: 60,
        colorSlot: 1,
        renderMode: 'fill',
      });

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
 * Resolves palette colors for a multi-part shape, seamlessly supporting Multi-Color palettes,
 * Monochrome tints/shades, Outline mode, and UseCurrentColor thumbnails.
 */
export function resolvePartColor(
  colorSlot: number,
  style?: Partial<ElementStyle>,
  useCurrentColor = false
): string {
  if (useCurrentColor) return 'currentColor';
  const baseFill = style?.fillColor ?? '#1D5BD6';
  const useMulti = style?.multiColor !== false;
  const pal = style?.palette && style.palette.length >= 2 ? style.palette : DEFAULT_MULTI_PALETTE;

  if (useMulti) {
    return pal[((colorSlot % pal.length) + pal.length) % pal.length];
  }

  // Monochrome tonal progression from baseFill
  const monoFactors = [1.0, 1.32, 0.72, 1.55, 0.52];
  return shadeHexColor(baseFill, monoFactors[colorSlot % monoFactors.length]);
}

/**
 * Converts a multi-part ShapeDNA into concrete SVG paths in artboard coordinates,
 * applying aspect ratio, rotation, optional Grid Map constraints, and active palette/stroke styles.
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

  const transformPoints = (rawPts: ShapePartPoint[]): Point2D[] => {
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
      return applyGridConstraintToPoints(mapped, gridCenter, gridCenter, gridHalf, gridMap);
    }
    return mapped;
  };

  const outlineOnly = style?.fillType === 'none';
  const userStrokeW = (style?.strokeWidth ?? 0) * strokeScale;
  const userStrokeColor = style?.strokeColor ?? '#0F172A';

  return shape.parts.map((part) => {
    const pts = transformPoints(part.points);
    const crisp = Boolean(gridMap && gridMap.enabled && gridMap.strength >= 60);
    let d = buildPartSubpath(pts, crisp ? 0 : part.smoothing, part.closed);
    if (part.holePoints && part.holePoints.length >= 3) {
      const holePts = transformPoints(part.holePoints);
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
