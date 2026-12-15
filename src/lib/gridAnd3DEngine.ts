import type {
  AnchorPoint,
  CanvasElement,
  Extrude3DConfig,
  GridMapConfig,
  GridMapType,
  TransformEffectConfig,
} from '../types/studio';

export interface Point2D {
  x: number;
  y: number;
}

export interface GridMapMeta {
  id: GridMapType;
  label: string;
  desc: string;
}

export const GRID_MAP_CATALOG: GridMapMeta[] = [
  { id: 'square', label: 'Square', desc: 'Orthogonal square lattice' },
  { id: 'polar', label: 'Polar', desc: 'Concentric rings and spokes' },
  { id: 'isometric', label: 'Isometric', desc: '60° triangular grid' },
  { id: 'diagonal', label: 'Diagonal', desc: '45° diamond lattice' },
  { id: 'golden', label: 'Golden', desc: 'Progressive harmonic intervals' },
  { id: 'vortex', label: 'Vortex', desc: 'Curved spiral radial grid' },
  { id: 'globe', label: 'Globe', desc: 'Spherical meridian arcs' },
  { id: 'mandala', label: 'Mandala', desc: 'Nested geometric star rings' },
];

export const DEFAULT_GRID_MAP: GridMapConfig = {
  enabled: false,
  type: 'square',
  subdivisions: 8,
  strength: 85,
  showOverlay: true,
  pixelPerfect: false,
};

export const DEFAULT_EXTRUDE_3D: Extrude3DConfig = {
  enabled: false,
  style: 'wireframe',
  depth: 16,
  tilt: 52,
  angle: 135,
  slices: 6,
};

export const DEFAULT_TRANSFORM_EFFECT: TransformEffectConfig = {
  enabled: false,
  scaleX: 100,
  scaleY: 100,
  linkScale: true,
  moveX: 0,
  moveY: 0,
  rotate: 0,
  reflectX: false,
  reflectY: false,
  scaleStrokes: true,
  random: false,
  anchor: 'mc',
  copies: 0,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Generates golden-ratio / logarithmic interval stops in [-1, 1]
 */
function getGoldenStops(subdivisions: number): number[] {
  const half = Math.max(2, Math.round(subdivisions / 2));
  const stops: number[] = [0];
  let accum = 0;
  const weights: number[] = [];
  for (let i = 0; i < half; i++) {
    weights.push(Math.pow(1.42, i));
  }
  const total = weights.reduce((a, b) => a + b, 0);
  for (const w of weights) {
    accum += w / total;
    stops.push(accum, -accum);
  }
  return stops.sort((a, b) => a - b);
}

function snapToStops(v: number, stops: number[]): number {
  let best = stops[0];
  let bestDist = Math.abs(v - best);
  for (let i = 1; i < stops.length; i++) {
    const d = Math.abs(v - stops[i]);
    if (d < bestDist) {
      bestDist = d;
      best = stops[i];
    }
  }
  return best;
}

/**
 * Pixel-Perfect Grid Quantization:
 * Snaps normalized [-1, 1] vertices onto exact grid cell corners OR exact half-cell midpoints
 * (allowing crisp full-cell and half-cell horizontal/vertical fills), then enforces strict
 * octilinear edge transitions (0°, 90°, or exact 45° diagonal cuts across cells) and removes
 * redundant collinear/duplicate points.
 */
function applyPixelPerfectOctilinear(
  normPts: Point2D[],
  subdivisions: number,
  closed = true
): Point2D[] {
  if (normPts.length < 2) return normPts;

  const n = Math.max(4, Math.min(16, subdivisions));
  // Each cell has width `2 / n`; half-cell resolution is `1 / n` -> integer lattice [-n..n]
  const halfCellStep = 1 / n;

  // Step 1: Quantize each vertex to nearest full-cell or half-cell node
  const snappedGrid: { u: number; v: number }[] = [];
  for (const p of normPts) {
    const u = Math.max(-n, Math.min(n, Math.round(p.x / halfCellStep)));
    const v = Math.max(-n, Math.min(n, Math.round(p.y / halfCellStep)));
    const prev = snappedGrid[snappedGrid.length - 1];
    if (!prev || prev.u !== u || prev.v !== v) {
      snappedGrid.push({ u, v });
    }
  }

  if (closed && snappedGrid.length > 1) {
    const first = snappedGrid[0];
    const last = snappedGrid[snappedGrid.length - 1];
    if (first.u === last.u && first.v === last.v) {
      snappedGrid.pop();
    }
  }

  if (snappedGrid.length < 2) {
    return snappedGrid.map((g) => ({ x: g.u * halfCellStep, y: g.v * halfCellStep }));
  }

  // Step 2: Enforce strict 0° / 90° / 45° octilinear edges between consecutive grid vertices.
  // Any oblique jump (|du| != |dv|, both nonzero) is decomposed into a 45° diagonal leg
  // plus an orthogonal grid/half-cell leg, choosing the elbow closest to the outer silhouette.
  const octilinear: { u: number; v: number }[] = [];
  const count = snappedGrid.length;
  const segCount = closed ? count : count - 1;

  for (let i = 0; i < segCount; i++) {
    const a = snappedGrid[i];
    const b = snappedGrid[(i + 1) % count];
    octilinear.push(a);

    const du = b.u - a.u;
    const dv = b.v - a.v;
    const adu = Math.abs(du);
    const adv = Math.abs(dv);

    if (adu > 0 && adv > 0 && adu !== adv) {
      const diag = Math.min(adu, adv);
      const su = Math.sign(du);
      const sv = Math.sign(dv);

      // Two valid octilinear elbows: diagonal-first vs orthogonal-first
      const elbow1 = { u: a.u + su * diag, v: a.v + sv * diag };
      const elbow2 = { u: b.u - su * diag, v: b.v - sv * diag };

      // Pick the elbow that preserves fuller outward geometric volume (larger radius from origin)
      const r1 = elbow1.u * elbow1.u + elbow1.v * elbow1.v;
      const r2 = elbow2.u * elbow2.u + elbow2.v * elbow2.v;
      const chosen = r1 >= r2 ? elbow1 : elbow2;

      if (
        (chosen.u !== a.u || chosen.v !== a.v) &&
        (chosen.u !== b.u || chosen.v !== b.v)
      ) {
        octilinear.push(chosen);
      }
    }
  }

  if (!closed) {
    octilinear.push(snappedGrid[count - 1]);
  }

  // Step 3: Simplify collinear consecutive segments & duplicate vertices
  const deduped: { u: number; v: number }[] = [];
  for (const pt of octilinear) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev.u !== pt.u || prev.v !== pt.v) {
      deduped.push(pt);
    }
  }
  if (closed && deduped.length > 2) {
    const first = deduped[0];
    const last = deduped[deduped.length - 1];
    if (first.u === last.u && first.v === last.v) {
      deduped.pop();
    }
  }

  if (deduped.length < 3) {
    return deduped.map((g) => ({ x: g.u * halfCellStep, y: g.v * halfCellStep }));
  }

  const simplified: { u: number; v: number }[] = [];
  const m = deduped.length;
  for (let i = 0; i < m; i++) {
    if (!closed && (i === 0 || i === m - 1)) {
      simplified.push(deduped[i]);
      continue;
    }
    const prev = deduped[(i - 1 + m) % m];
    const curr = deduped[i];
    const next = deduped[(i + 1) % m];
    const d1u = curr.u - prev.u;
    const d1v = curr.v - prev.v;
    const d2u = next.u - curr.u;
    const d2v = next.v - curr.v;
    // Cross product === 0 and same direction => collinear redundant point
    const cross = d1u * d2v - d1v * d2u;
    const dot = d1u * d2u + d1v * d2v;
    if (cross === 0 && dot > 0) continue;
    simplified.push(curr);
  }

  const finalPts = simplified.length >= (closed ? 3 : 2) ? simplified : deduped;
  return finalPts.map((g) => ({
    x: Math.max(-1, Math.min(1, g.u * halfCellStep)),
    y: Math.max(-1, Math.min(1, g.v * halfCellStep)),
  }));
}

/**
 * Constrains a shape's 2D contour points directly onto the selected geometric Grid Map.
 * Points are mapped into normalized [-1, 1] artboard space, snapped to grid intersections,
 * and blended smoothly using `grid.strength`.
 * When `grid.pixelPerfect` is enabled, vertices quantize strictly onto grid lines,
 * half-cell midpoints, and exact 45° diagonal cuts.
 */
export function applyGridConstraintToPoints(
  points: Point2D[],
  cx: number,
  cy: number,
  halfExtent: number,
  grid: GridMapConfig,
  closed = true
): Point2D[] {
  if (!grid.enabled || (!grid.pixelPerfect && grid.strength <= 0) || halfExtent <= 0) return points;

  const t = grid.pixelPerfect ? 1 : Math.max(0, Math.min(1, grid.strength / 100));
  const n = Math.max(4, Math.min(16, grid.subdivisions));
  const step = 2 / n;
  const goldenStops = grid.type === 'golden' ? getGoldenStops(n) : [];

  const normSnapped: Point2D[] = points.map((pt) => {
    const nx = (pt.x - cx) / halfExtent;
    const ny = (pt.y - cy) / halfExtent;
    let sx = nx;
    let sy = ny;

    switch (grid.type) {
      case 'square': {
        const snapStep = grid.pixelPerfect ? step / 2 : step;
        sx = Math.round(nx / snapStep) * snapStep;
        sy = Math.round(ny / snapStep) * snapStep;
        break;
      }
      case 'polar': {
        const r = Math.hypot(nx, ny);
        const theta = Math.atan2(ny, nx);
        const rStep = 1 / Math.max(2, Math.round(n / 2));
        const aStep = (Math.PI * 2) / (n * 2);
        const sr = Math.min(1, Math.round(r / rStep) * rStep);
        const st = Math.round(theta / aStep) * aStep;
        sx = Math.cos(st) * sr;
        sy = Math.sin(st) * sr;
        break;
      }
      case 'isometric': {
        // 60° triangular lattice basis: e1 = (1, 0), e2 = (0.5, sqrt(3)/2)
        const s = 2 / n;
        const h = (s * Math.sqrt(3)) / 2;
        const row = Math.round(ny / h);
        const rowOffset = (row % 2 !== 0 ? 0.5 : 0) * s;
        const col = Math.round((nx - rowOffset) / s);
        sx = col * s + rowOffset;
        sy = row * h;
        break;
      }
      case 'diagonal': {
        // Rotate 45°, snap to square lattice, rotate back -45°
        const invSqrt2 = Math.SQRT1_2;
        const rx = (nx + ny) * invSqrt2;
        const ry = (-nx + ny) * invSqrt2;
        const dStep = (2 / n) * Math.SQRT2 * (grid.pixelPerfect ? 0.5 : 0.72);
        const srx = Math.round(rx / dStep) * dStep;
        const sry = Math.round(ry / dStep) * dStep;
        sx = (srx - sry) * invSqrt2;
        sy = (srx + sry) * invSqrt2;
        break;
      }
      case 'golden': {
        sx = snapToStops(nx, goldenStops);
        sy = snapToStops(ny, goldenStops);
        break;
      }
      case 'vortex': {
        const r = Math.hypot(nx, ny);
        const theta = Math.atan2(ny, nx);
        const rStep = 1 / Math.max(3, Math.round(n / 2));
        const sr = Math.min(1, Math.round(r / rStep) * rStep);
        const twist = sr * 1.15;
        const spokes = Math.max(6, n);
        const aStep = (Math.PI * 2) / spokes;
        const st = Math.round((theta - twist) / aStep) * aStep + twist;
        sx = Math.cos(st) * sr;
        sy = Math.sin(st) * sr;
        break;
      }
      case 'globe': {
        // Quantize along spherical parallels & meridians
        const latStep = 2 / n;
        const syRaw = Math.max(-0.98, Math.min(0.98, Math.round(ny / latStep) * latStep));
        const maxChordX = Math.max(0.15, Math.sqrt(Math.max(0, 1 - syRaw * syRaw)));
        const meridians = Math.max(4, n);
        const mNorm = Math.max(-1, Math.min(1, nx / maxChordX));
        const angle = Math.asin(mNorm);
        const aStep = Math.PI / meridians;
        const sAngle = Math.round(angle / aStep) * aStep;
        sx = Math.sin(sAngle) * maxChordX;
        sy = syRaw;
        break;
      }
      case 'mandala': {
        const r = Math.hypot(nx, ny);
        const theta = Math.atan2(ny, nx);
        const rings = Math.max(3, Math.round(n / 2));
        const spokes = Math.max(6, n);
        const aStep = (Math.PI * 2) / spokes;
        const st = Math.round(theta / aStep) * aStep;
        const ringIdx = Math.round(r * rings);
        const mod = ringIdx % 2 === 0 ? 1 : 0.86;
        const sr = Math.min(1, (ringIdx / rings) * mod);
        sx = Math.cos(st) * sr;
        sy = Math.sin(st) * sr;
        break;
      }
    }

    // Clamp strictly within grid bounds [-1, 1]
    sx = Math.max(-1, Math.min(1, sx));
    sy = Math.max(-1, Math.min(1, sy));

    return {
      x: lerp(nx, sx, t),
      y: lerp(ny, sy, t),
    };
  });

  const finalNorm = grid.pixelPerfect
    ? applyPixelPerfectOctilinear(normSnapped, n, closed)
    : normSnapped;

  return finalNorm.map((p) => ({
    x: cx + p.x * halfExtent,
    y: cy + p.y * halfExtent,
  }));
}

/**
 * Generates crisp blueprint vector overlay SVG path(s) for any of the 8 Grid Map systems.
 */
export function buildGridOverlayPath(grid: GridMapConfig, size: number): string {
  const n = Math.max(4, Math.min(16, grid.subdivisions));
  const pad = size * 0.06;
  const span = size - pad * 2;
  const cx = size / 2;
  const cy = size / 2;
  const rMax = span / 2;
  const fmt = (v: number) => v.toFixed(2);
  const parts: string[] = [];

  // Outer construction frame
  parts.push(
    `M ${fmt(pad)} ${fmt(pad)} H ${fmt(size - pad)} V ${fmt(size - pad)} H ${fmt(pad)} Z`
  );

  switch (grid.type) {
    case 'square': {
      const step = span / n;
      for (let i = 1; i < n; i++) {
        const p = pad + i * step;
        parts.push(`M ${fmt(p)} ${fmt(pad)} V ${fmt(size - pad)}`);
        parts.push(`M ${fmt(pad)} ${fmt(p)} H ${fmt(size - pad)}`);
      }
      // Subtle half-cell crosshair ticks when Pixel Perfect is active
      if (grid.pixelPerfect) {
        const tick = Math.min(step * 0.14, size * 0.015);
        for (let gy = 0; gy < n; gy++) {
          for (let gx = 0; gx < n; gx++) {
            const mx = pad + (gx + 0.5) * step;
            const my = pad + (gy + 0.5) * step;
            parts.push(`M ${fmt(mx - tick)} ${fmt(my)} H ${fmt(mx + tick)}`);
            parts.push(`M ${fmt(mx)} ${fmt(my - tick)} V ${fmt(my + tick)}`);
          }
        }
      }
      break;
    }
    case 'polar': {
      const rings = Math.max(2, Math.round(n / 2));
      for (let i = 1; i <= rings; i++) {
        const r = (rMax * i) / rings;
        parts.push(
          `M ${fmt(cx - r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}`
        );
      }
      const spokes = n * 2;
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        parts.push(`M ${fmt(cx)} ${fmt(cy)} L ${fmt(cx + Math.cos(a) * rMax)} ${fmt(cy + Math.sin(a) * rMax)}`);
      }
      break;
    }
    case 'isometric': {
      const step = span / n;
      const h = (step * Math.sqrt(3)) / 2;
      for (let y = pad; y <= size - pad + 0.1; y += h) {
        parts.push(`M ${fmt(pad)} ${fmt(y)} H ${fmt(size - pad)}`);
      }
      // 60° and 120° diagonal families
      const slope = Math.sqrt(3);
      for (let k = -n; k <= n * 2; k++) {
        const x0 = pad + k * step;
        const x1 = x0 + span / slope;
        parts.push(`M ${fmt(x0)} ${fmt(pad)} L ${fmt(x1)} ${fmt(size - pad)}`);
        const x2 = x0 - span / slope;
        parts.push(`M ${fmt(x0)} ${fmt(pad)} L ${fmt(x2)} ${fmt(size - pad)}`);
      }
      break;
    }
    case 'diagonal': {
      const step = span / n;
      for (let k = -n; k <= n * 2; k++) {
        const x0 = pad + k * step;
        parts.push(`M ${fmt(x0)} ${fmt(pad)} L ${fmt(x0 + span)} ${fmt(size - pad)}`);
        parts.push(`M ${fmt(x0)} ${fmt(pad)} L ${fmt(x0 - span)} ${fmt(size - pad)}`);
      }
      break;
    }
    case 'golden': {
      const stops = getGoldenStops(n);
      for (const s of stops) {
        const px = cx + s * rMax;
        const py = cy + s * rMax;
        parts.push(`M ${fmt(px)} ${fmt(pad)} V ${fmt(size - pad)}`);
        parts.push(`M ${fmt(pad)} ${fmt(py)} H ${fmt(size - pad)}`);
      }
      break;
    }
    case 'vortex': {
      const rings = Math.max(3, Math.round(n / 2));
      for (let i = 1; i <= rings; i++) {
        const r = (rMax * i) / rings;
        parts.push(
          `M ${fmt(cx - r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}`
        );
      }
      const spokes = Math.max(6, n);
      for (let i = 0; i < spokes; i++) {
        const baseA = (i / spokes) * Math.PI * 2;
        let seg = `M ${fmt(cx)} ${fmt(cy)}`;
        for (let s = 1; s <= 12; s++) {
          const frac = s / 12;
          const a = baseA + frac * 1.15;
          const r = frac * rMax;
          seg += ` L ${fmt(cx + Math.cos(a) * r)} ${fmt(cy + Math.sin(a) * r)}`;
        }
        parts.push(seg);
      }
      break;
    }
    case 'globe': {
      // Outer circle
      parts.push(
        `M ${fmt(cx - rMax)} ${fmt(cy)} A ${fmt(rMax)} ${fmt(rMax)} 0 1 0 ${fmt(cx + rMax)} ${fmt(cy)} A ${fmt(rMax)} ${fmt(rMax)} 0 1 0 ${fmt(cx - rMax)} ${fmt(cy)}`
      );
      // Latitude parallels
      for (let i = 1; i < n; i++) {
        const ny = -1 + (2 * i) / n;
        const y = cy + ny * rMax;
        const chord = Math.sqrt(Math.max(0, 1 - ny * ny)) * rMax;
        parts.push(`M ${fmt(cx - chord)} ${fmt(y)} H ${fmt(cx + chord)}`);
      }
      // Vertical elliptical meridians
      const meridians = Math.max(3, Math.round(n / 2));
      for (let i = 1; i < meridians; i++) {
        const rx = (rMax * i) / meridians;
        parts.push(
          `M ${fmt(cx)} ${fmt(cy - rMax)} A ${fmt(rx)} ${fmt(rMax)} 0 1 0 ${fmt(cx)} ${fmt(cy + rMax)} A ${fmt(rx)} ${fmt(rMax)} 0 1 0 ${fmt(cx)} ${fmt(cy - rMax)}`
        );
      }
      parts.push(`M ${fmt(cx)} ${fmt(cy - rMax)} V ${fmt(cy + rMax)}`);
      break;
    }
    case 'mandala': {
      const rings = Math.max(3, Math.round(n / 2));
      const spokes = Math.max(6, n);
      for (let rIdx = 1; rIdx <= rings; rIdx++) {
        const r = (rMax * rIdx) / rings;
        parts.push(
          `M ${fmt(cx - r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}`
        );
        // Inscribed polygon ring
        let poly = '';
        for (let k = 0; k < spokes; k++) {
          const a = (k / spokes) * Math.PI * 2 + (rIdx % 2 === 0 ? Math.PI / spokes : 0);
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          poly += k === 0 ? `M ${fmt(px)} ${fmt(py)}` : ` L ${fmt(px)} ${fmt(py)}`;
        }
        parts.push(`${poly} Z`);
      }
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * Math.PI * 2;
        parts.push(`M ${fmt(cx)} ${fmt(cy)} L ${fmt(cx + Math.cos(a) * rMax)} ${fmt(cy + Math.sin(a) * rMax)}`);
      }
      break;
    }
  }

  return parts.join(' ');
}

export interface ExtrudedFace {
  d: string;
  shade: number; // 0.45..1.15 luminance multiplier
  isTop: boolean;
}

/**
 * Projects a 2D shape contour into crisp simple 3D isometric/extruded vector facets.
 * Supports `wireframe` (clean technical isometric lines), `shaded` (lit top + shaded side walls),
 * and `slices` (stacked architectural 3D rings).
 */
export function build3DExtrudeFaces(
  points: Point2D[],
  cx: number,
  cy: number,
  extrude: Extrude3DConfig,
  artboardSize: number
): ExtrudedFace[] {
  if (points.length < 3) return [];

  const fmt = (v: number) => v.toFixed(2);
  const tiltRad = (Math.max(15, Math.min(85, extrude.tilt)) * Math.PI) / 180;
  const squashY = Math.cos(tiltRad); // Isometric vertical compression
  const angleRad = (extrude.angle * Math.PI) / 180;
  const depthScaled = (extrude.depth / 120) * artboardSize;

  const dx = Math.cos(angleRad) * depthScaled * 0.65;
  const dy = Math.sin(angleRad) * depthScaled * 0.65 + depthScaled * 0.45;

  // Decimate smoothly for clean architectural facets (max 48 vertices so side quads stay crisp)
  const stride = Math.max(1, Math.floor(points.length / 40));
  const sampled: Point2D[] = [];
  for (let i = 0; i < points.length; i += stride) {
    sampled.push(points[i]);
  }

  const projectPoint = (pt: Point2D, offsetFrac: number): Point2D => {
    const lx = pt.x - cx;
    const ly = (pt.y - cy) * Math.max(0.32, squashY);
    return {
      x: cx + lx + dx * (offsetFrac - 0.5),
      y: cy + ly + dy * (offsetFrac - 0.5),
    };
  };

  const toPolyPath = (pts: Point2D[]) =>
    pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(p.x)} ${fmt(p.y)}`).join(' ') + ' Z';

  if (extrude.style === 'slices') {
    const count = Math.max(3, Math.min(12, extrude.slices));
    const faces: ExtrudedFace[] = [];
    for (let s = count - 1; s >= 0; s--) {
      const frac = s / Math.max(1, count - 1);
      const ring = sampled.map((pt) => projectPoint(pt, frac));
      const shade = 0.62 + (1 - frac) * 0.42;
      faces.push({
        d: toPolyPath(ring),
        shade,
        isTop: s === 0,
      });
    }
    return faces;
  }

  const topPts = sampled.map((pt) => projectPoint(pt, 0));
  const botPts = sampled.map((pt) => projectPoint(pt, 1));

  const sideQuads: { d: string; depthY: number; shade: number }[] = [];
  const m = topPts.length;

  for (let i = 0; i < m; i++) {
    const next = (i + 1) % m;
    const t0 = topPts[i];
    const t1 = topPts[next];
    const b1 = botPts[next];
    const b0 = botPts[i];

    // Edge tangent for directional shading
    const ex = t1.x - t0.x;
    const ey = t1.y - t0.y;
    const len = Math.hypot(ex, ey) || 1;
    // Outward normal
    const nx = ey / len;
    const ny = -ex / len;

    // Directional light from top-left (-0.6, -0.8)
    const lightDot = nx * -0.55 + ny * -0.75;
    const shade = 0.66 + (lightDot + 1) * 0.16;
    const avgY = (t0.y + t1.y + b0.y + b1.y) / 4;

    sideQuads.push({
      d: `M ${fmt(t0.x)} ${fmt(t0.y)} L ${fmt(t1.x)} ${fmt(t1.y)} L ${fmt(b1.x)} ${fmt(b1.y)} L ${fmt(b0.x)} ${fmt(b0.y)} Z`,
      depthY: avgY,
      shade,
    });
  }

  // Painter's algorithm sort: back walls first, front walls last
  sideQuads.sort((a, b) => a.depthY - b.depthY);

  const faces: ExtrudedFace[] = [
    { d: toPolyPath(botPts), shade: 0.55, isTop: false },
    ...sideQuads.map((q) => ({ d: q.d, shade: q.shade, isTop: false })),
    { d: toPolyPath(topPts), shade: 1.0, isTop: true },
  ];

  return faces;
}

/**
 * Adjusts hex color brightness by a multiplier for 3D side-wall shading.
 */
export function shadeHexColor(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export interface TransformInstance {
  key: string;
  svgTransform: string;
  strokeScale: number;
  copyIndex: number;
}

function getAnchorOffset(anchor: AnchorPoint, radius: number): Point2D {
  const mapX: Record<AnchorPoint, number> = {
    tl: -1,
    tc: 0,
    tr: 1,
    ml: -1,
    mc: 0,
    mr: 1,
    bl: -1,
    bc: 0,
    br: 1,
  };
  const mapY: Record<AnchorPoint, number> = {
    tl: -1,
    tc: -1,
    tr: -1,
    ml: 0,
    mc: 0,
    mr: 0,
    bl: 1,
    bc: 1,
    br: 1,
  };
  return {
    x: mapX[anchor] * radius,
    y: mapY[anchor] * radius,
  };
}

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Computes Illustrator-style recursive Transform Effect copies (Scale, Move, Rotate, Reflect X/Y,
 * 9-point Anchor, Scale Strokes, Random jitter, Copies 0..24).
 */
export function computeTransformInstances(
  el: CanvasElement,
  artboardSize: number
): TransformInstance[] {
  const tf = el.transformEffect;
  if (!tf || !tf.enabled) {
    return [{ key: 'base', svgTransform: '', strokeScale: 1, copyIndex: 0 }];
  }

  const radius = artboardSize * 0.42 * el.scale;
  const anchorOff = getAnchorOffset(tf.anchor, radius);
  const px = el.x + anchorOff.x;
  const py = el.y + anchorOff.y;

  const copies = Math.max(0, Math.min(24, Math.round(tf.copies)));
  const instances: TransformInstance[] = [];

  // If copies === 0, apply the single transform directly to the object itself (matching Illustrator)
  const startStep = copies === 0 ? 1 : 0;
  const endStep = copies === 0 ? 1 : copies;

  for (let k = startStep; k <= endStep; k++) {
    if (k === 0) {
      instances.push({ key: 'copy-0', svgTransform: '', strokeScale: 1, copyIndex: 0 });
      continue;
    }

    const rJitter = tf.random ? (seededUnit(k * 17 + 1) - 0.5) * 18 : 0;
    const mJitterX = tf.random ? (seededUnit(k * 29 + 3) - 0.5) * 8 : 0;
    const mJitterY = tf.random ? (seededUnit(k * 43 + 7) - 0.5) * 8 : 0;
    const sJitter = tf.random ? 0.9 + seededUnit(k * 61 + 11) * 0.2 : 1;

    const sxMag = Math.pow(Math.max(0.15, tf.scaleX / 100), k) * sJitter;
    const syMag = Math.pow(Math.max(0.15, tf.scaleY / 100), k) * sJitter;
    const flipX = tf.reflectX && k % 2 === 1 ? -1 : 1;
    const flipY = tf.reflectY && k % 2 === 1 ? -1 : 1;
    const sx = sxMag * flipX;
    const sy = syMag * flipY;

    const tx = tf.moveX * k + mJitterX;
    const ty = tf.moveY * k + mJitterY;
    const rot = tf.rotate * k + rJitter;

    const svgTransform = `translate(${(px + tx).toFixed(2)} ${(py + ty).toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${(-px).toFixed(2)} ${(-py).toFixed(2)})`;
    const avgScale = (Math.abs(sx) + Math.abs(sy)) / 2;
    const strokeScale = tf.scaleStrokes ? 1 : 1 / Math.max(0.2, avgScale);

    instances.push({
      key: `copy-${k}`,
      svgTransform,
      strokeScale,
      copyIndex: k,
    });
  }

  return instances;
}
