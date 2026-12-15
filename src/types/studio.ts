export type PrimitiveType =
  | 'circle'
  | 'triangle'
  | 'square'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star4'
  | 'star5'
  | 'star6'
  | 'cross'
  | 'crescent'
  | 'capsule'
  | 'clover'
  | 'heart'
  | 'arch'
  | 'petal'
  | 'sparkle'
  | 'hourglass'
  | 'scallop';

export type BreedMode =
  | 'morph'
  | 'union'
  | 'intersect'
  | 'harmonic'
  | 'symmetry'
  | 'cutout'
  | 'bauhaus'
  | 'rosette'
  | 'truchet'
  | 'superformula'
  | 'spirograph'
  | 'vortex'
  | 'phyllotaxis'
  | 'stripes'
  | 'totem'
  | 'lissajous';

export type OverlapMode =
  | 'normal'
  | 'union'
  | 'intersect'
  | 'exclude'
  | 'subtract'
  | 'overlay'
  | 'vivid';

export type GridMapType =
  | 'square'
  | 'polar'
  | 'isometric'
  | 'diagonal'
  | 'golden'
  | 'vortex'
  | 'globe'
  | 'mandala';

export type Extrude3DStyle = 'wireframe' | 'shaded' | 'slices';

export type AnchorPoint =
  | 'tl'
  | 'tc'
  | 'tr'
  | 'ml'
  | 'mc'
  | 'mr'
  | 'bl'
  | 'bc'
  | 'br';

export type ExportFormat = 'svg' | 'png' | 'jpg' | 'webp';

export type FillType = 'solid' | 'gradient' | 'none';

export type LayoutMode = 'standard' | 'swapped' | 'focus';

export type GridPattern = 'dots' | 'grid' | 'plain';

export type DensityMode = 'comfortable' | 'compact';

export interface ShapeModifiers {
  /** Dynamic sides/points for polygons & stars (3..16) */
  sides?: number;
  /** Inner valley ratio for stars/clovers (0.18..0.85) */
  innerRadius?: number;
  /** Sweep angle in degrees (30..360) for 1/4, 1/3, 1/2, 2/3, 3/4, full derivatives */
  sweepAngle: number;
  /** Starting rotation angle of the fraction cut in degrees (0..360) */
  sliceOffset: number;
  /** Horizontal stretch (0.45..1.75) e.g. Circle -> Oval */
  aspectX: number;
  /** Vertical stretch (0.45..1.75) */
  aspectY: number;
}

export interface GridMapConfig {
  enabled: boolean;
  type: GridMapType;
  subdivisions: number; // 4..16
  strength: number; // 0..100 (snap influence)
  showOverlay: boolean;
  /** Snap strictly to grid cells, half-cell midpoints, and 45° diagonals with razor-sharp corners */
  pixelPerfect?: boolean;
}

export interface Extrude3DConfig {
  enabled: boolean;
  style: Extrude3DStyle;
  depth: number; // 4..36
  tilt: number; // 20..80 (isometric pitch degrees)
  angle: number; // 0..360 (extrusion azimuth)
  slices: number; // 3..10 (used for layered slices mode)
}

export interface TransformEffectConfig {
  enabled: boolean;
  scaleX: number; // 50..150 (%)
  scaleY: number; // 50..150 (%)
  linkScale: boolean;
  moveX: number; // -60..60 (px in artboard units)
  moveY: number; // -60..60 (px in artboard units)
  rotate: number; // -180..180 (deg)
  reflectX: boolean;
  reflectY: boolean;
  scaleStrokes: boolean;
  random: boolean;
  anchor: AnchorPoint;
  copies: number; // 0..24
}

export interface ShapePartPoint {
  x: number; // normalized [-1..1]
  y: number; // normalized [-1..1]
}

export interface ShapePartSpec {
  /** Normalized 2D vertices in [-1..1] local unit space */
  points: ShapePartPoint[];
  /** Closed polygon vs open stroked path (arches, ribbons, vortex lines) */
  closed: boolean;
  /** Optional inner cutout contour (rendered evenodd) */
  holePoints?: ShapePartPoint[];
  /** Corner smoothing (0 = crisp geometric, 100 = smooth cubic curve) */
  smoothing: number;
  /** Color slot index (0..4) resolved against active multi-color palette */
  colorSlot: number;
  /** Fill, stroke, or both */
  renderMode: 'fill' | 'stroke' | 'both';
  /** Stroke thickness relative to shape radiusPx when renderMode uses stroke */
  strokeRatio?: number;
  /** Optional opacity override (0.1..1) */
  opacity?: number;
  /** Clip this part strictly inside the parent shape's outer silhouette */
  clipToOuter?: boolean;
}

export interface ShapeDNA {
  id: string;
  name: string;
  generation: number;
  lineage: string;
  /** Polar radii array in normalized [0.08..1.0] space, length = CONTOUR_SAMPLES */
  radii: number[];
  /** Optional inner cutout contour radii (for evenodd cutout shapes) */
  innerRadii?: number[];
  /** Scale of inner cutout (0.15 - 0.8) */
  innerScale?: number;
  /** Rotation offset of inner cutout in degrees */
  innerRotation?: number;
  /** Corner smoothing (0 = crisp polygon, 100 = smooth cubic bezier) */
  smoothing: number;
  /** Source primitive key if primitive */
  primitiveType?: PrimitiveType;
  /** Uploaded image source if derived from user upload */
  sourceImageUrl?: string;
  /** Geometric derivatives: sides, fraction sweep (1/2, 1/3, 1/4), oval aspect stretch */
  modifiers?: ShapeModifiers;
  /** Optional multi-part algorithmic/modular vector composition */
  parts?: ShapePartSpec[];
  /** Math algorithm label for display & metadata */
  algorithmTag?: string;
}

export interface BreedingParams {
  mode: BreedMode;
  ratio: number; // 0..100
  rotationB: number; // 0..360
  smoothing: number; // 0..100
  symmetryFolds: number; // 0 (off), 3, 4, 5, 6, 8
  innerScale: number; // 20..78
  /** Algorithmic complexity / order (2..12: petals, grid NxN, vortex rings, frequency) */
  mathOrder: number;
  /** Deterministic mathematical sub-variant selector (0..7) */
  mathVariant: number;
  /** Optional procedural genotype seed guaranteeing 100% unique structures */
  mathSeed?: number;
}

export interface ElementStyle {
  fillType: FillType;
  fillColor: string;
  gradientColor2: string;
  gradientAngle: number;
  strokeColor: string;
  strokeWidth: number; // 0..10
  opacity: number; // 0.1..1
  /** Enable multi-color palette rendering for modular & algorithmic shapes */
  multiColor?: boolean;
  /** Curated palette (up to 5 colors) used by multi-part algorithmic compositions */
  palette?: string[];
  /** Strict maximum number of distinct colors allowed (1..5) */
  maxColors?: number;
}

export interface CanvasElement {
  id: string;
  name: string;
  shape: ShapeDNA;
  /** Artboard coordinates (0..artboardSize), centered at artboardSize/2 */
  x: number;
  y: number;
  scale: number; // 0.15..2.2
  rotation: number; // degrees
  visible: boolean;
  locked: boolean;
  style: ElementStyle;
  /** Geometric overlap / intersection interaction mode with underlying elements */
  overlapMode: OverlapMode;
  /** Optional simple 3D vector projection */
  extrude3D: Extrude3DConfig;
  /** Optional Illustrator-style compound Transform Effect */
  transformEffect: TransformEffectConfig;
  /** Optional image asset clipped inside this geometric shape */
  imageFillUrl?: string;
  imageFillScale?: number;
  imageTint?: string;
  imageTintOpacity?: number;
}

export interface UploadedAsset {
  id: string;
  name: string;
  previewUrl: string;
  originalWidth: number;
  originalHeight: number;
  workingWidth: number;
  workingHeight: number;
  wasDownscaled: boolean;
  tracedShape: ShapeDNA;
}

export interface BatchItem {
  id: string;
  index: number;
  name: string;
  shape: ShapeDNA;
  style: ElementStyle;
  rotation: number;
  excluded: boolean;
  seedTag: string;
}

export interface BatchConfig {
  count: number; // 1..100 (clamped dynamically by resolution)
  artboardSize: number; // default 120
  formats: ExportFormat[];
  backgroundColor: string; // 'transparent' or hex
  palette: string[];
  variationIntensity: number; // 0..100
  seed: number;
  packName: string;
  /** Generate variations of current mode or a full multi-algorithm graphic element sheet */
  algorithmScope?: 'current' | 'element-sheet';
  /** Maximum number of colors allowed per pack (strictly 1..5) */
  maxColors?: number;
}

export interface StudioPreset {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  isBuiltIn?: boolean;
  breeding: BreedingParams;
  style: ElementStyle;
  artboardSize: number;
  artboardBg: string;
  palette: string[];
  sampleShape: ShapeDNA;
  gridMap?: GridMapConfig;
}

export interface AppearanceSettings {
  theme: 'light' | 'dark';
  accentColor: string;
  layout: LayoutMode;
  gridPattern: GridPattern;
  density: DensityMode;
}

export type ActiveTab = 'canvas' | 'batch' | 'presets';
