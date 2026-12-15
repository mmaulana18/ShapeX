import JSZip from 'jszip';
import type {
  BatchConfig,
  BatchItem,
  CanvasElement,
  ElementStyle,
  ExportFormat,
  GridMapConfig,
  ShapeDNA,
} from '../types/studio';
import { shapeToPoints, shapeToSvgPath } from './geometryEngine';
import { resolveShapeParts } from './mathCompositionEngine';
import {
  build3DExtrudeFaces,
  computeTransformInstances,
  shadeHexColor,
} from './gridAnd3DEngine';

function escapeAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function renderGradientDef(id: string, style: ElementStyle): string {
  const rad = (style.gradientAngle * Math.PI) / 180;
  const x1 = (50 - Math.cos(rad) * 50).toFixed(1);
  const y1 = (50 - Math.sin(rad) * 50).toFixed(1);
  const x2 = (50 + Math.cos(rad) * 50).toFixed(1);
  const y2 = (50 + Math.sin(rad) * 50).toFixed(1);
  return `<linearGradient id="${id}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">
      <stop offset="0%" stop-color="${escapeAttr(style.fillColor)}" />
      <stop offset="100%" stop-color="${escapeAttr(style.gradientColor2)}" />
    </linearGradient>`;
}

function renderSingleElementMarkup(
  el: CanvasElement,
  idx: number,
  sourceArtboardSize: number,
  gridMap: GridMapConfig | undefined,
  defs: string[],
  overrideFill?: string,
  overrideStroke?: string,
  overrideStrokeWidth?: number
): { markup: string; rawPathD: string } {
  const radiusPx = sourceArtboardSize * 0.42 * el.scale;
  const d = shapeToSvgPath(el.shape, el.x, el.y, radiusPx, el.rotation, gridMap, sourceArtboardSize);
  const instances = computeTransformInstances(el, sourceArtboardSize);

  let fillAttr = overrideFill ?? el.style.fillColor;
  if (!overrideFill) {
    if (el.style.fillType === 'none') {
      fillAttr = 'none';
    } else if (el.style.fillType === 'gradient') {
      const gradId = `grad-${idx}`;
      defs.push(renderGradientDef(gradId, el.style));
      fillAttr = `url(#${gradId})`;
    }
  }

  const baseStrokeColor = overrideStroke ?? el.style.strokeColor;
  const baseStrokeW = overrideStrokeWidth ?? el.style.strokeWidth;

  // Render simple 3D isometric/extruded projection if enabled
  if (el.extrude3D && el.extrude3D.enabled) {
    const pts = shapeToPoints(
      el.shape,
      el.x,
      el.y,
      radiusPx,
      el.rotation,
      gridMap,
      sourceArtboardSize
    );
    const faces = build3DExtrudeFaces(pts, el.x, el.y, el.extrude3D, sourceArtboardSize);
    const wireStroke =
      el.style.strokeWidth > 0
        ? el.style.strokeColor
        : el.extrude3D.style === 'wireframe'
        ? '#18181B'
        : shadeHexColor(el.style.fillColor, 0.52);
    const wireW = Math.max(1.2, el.style.strokeWidth || sourceArtboardSize / 78);

    const copiesMarkup = instances
      .map((inst) => {
        const facePaths = faces
          .map((f) => {
            let fFill = fillAttr;
            if (el.extrude3D.style === 'wireframe') {
              fFill = f.isTop ? '#FFFFFF' : shadeHexColor('#F4F4F5', Math.max(0.84, f.shade));
            } else if (el.extrude3D.style === 'slices') {
              fFill = el.style.fillType === 'none' ? 'none' : shadeHexColor(el.style.fillColor, f.shade);
            } else if (el.style.fillType === 'solid') {
              fFill = shadeHexColor(el.style.fillColor, f.shade);
            }
            const sw = (wireW * inst.strokeScale).toFixed(2);
            return `<path d="${f.d}" fill="${escapeAttr(fFill)}" stroke="${escapeAttr(wireStroke)}" stroke-width="${sw}" stroke-linejoin="round" />`;
          })
          .join('\n      ');
        const tfAttr = inst.svgTransform ? ` transform="${inst.svgTransform}"` : '';
        return `    <g${tfAttr}>${facePaths}</g>`;
      })
      .join('\n');

    return {
      markup: `  <g opacity="${el.style.opacity}">\n${copiesMarkup}\n  </g>`,
      rawPathD: d,
    };
  }

  // Multi-part algorithmic / Bauhaus composition (with Transform Effect copies)
  if (el.shape.parts && el.shape.parts.length > 0 && !el.imageFillUrl && !overrideFill) {
    const outerClipId = `outer-clip-${idx}`;
    const resolvedBase = resolveShapeParts(
      el.shape,
      el.x,
      el.y,
      radiusPx,
      el.rotation,
      el.style,
      gridMap,
      sourceArtboardSize,
      false,
      1
    );
    if (resolvedBase.some((p) => p.clipToOuter)) {
      defs.push(`<clipPath id="${outerClipId}"><path d="${d}" clip-rule="evenodd" /></clipPath>`);
    }

    const copiesMarkup = instances
      .map((inst) => {
        const tfAttr = inst.svgTransform ? ` transform="${inst.svgTransform}"` : '';
        const partsMarkup = resolvedBase
          .map((part) => {
            const sw =
              overrideStrokeWidth === 0
                ? 0
                : Number((part.strokeWidth * inst.strokeScale).toFixed(2));
            const strokeVal = sw > 0 ? escapeAttr(part.stroke) : 'none';
            const clipAttr = part.clipToOuter ? ` clip-path="url(#${outerClipId})"` : '';
            const opAttr = part.opacity < 1 ? ` opacity="${part.opacity}"` : '';
            return `<path d="${part.d}" fill="${escapeAttr(part.fill)}" fill-rule="${part.fillRule}" stroke="${strokeVal}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${opAttr}${clipAttr} />`;
          })
          .join('\n      ');
        return `    <g${tfAttr}>\n      ${partsMarkup}\n    </g>`;
      })
      .join('\n');

    return {
      markup: `  <g opacity="${el.style.opacity}">\n${copiesMarkup}\n  </g>`,
      rawPathD: d,
    };
  }

  // Standard 2D (with optional image mask and Transform Effect copies)
  const copiesMarkup = instances
    .map((inst) => {
      const tfAttr = inst.svgTransform ? ` transform="${inst.svgTransform}"` : '';
      const sw = baseStrokeW > 0 ? Number((baseStrokeW * inst.strokeScale).toFixed(2)) : 0;
      const strokeAttr = sw > 0 ? escapeAttr(baseStrokeColor) : 'none';

      if (el.imageFillUrl && !overrideFill) {
        const clipId = `clip-${idx}-${inst.copyIndex}`;
        defs.push(`<clipPath id="${clipId}"><path d="${d}" clip-rule="evenodd" /></clipPath>`);
        const imgScale = el.imageFillScale ?? 1;
        const box = radiusPx * 2.15 * imgScale;
        const imgX = (el.x - box / 2).toFixed(2);
        const imgY = (el.y - box / 2).toFixed(2);
        return `    <g${tfAttr}>
      <g clip-path="url(#${clipId})">
        <image href="${escapeAttr(el.imageFillUrl)}" x="${imgX}" y="${imgY}" width="${box.toFixed(2)}" height="${box.toFixed(2)}" preserveAspectRatio="xMidYMid slice" />
        ${
          el.imageTint && (el.imageTintOpacity ?? 0) > 0
            ? `<rect x="${imgX}" y="${imgY}" width="${box.toFixed(2)}" height="${box.toFixed(2)}" fill="${escapeAttr(el.imageTint)}" opacity="${el.imageTintOpacity}" />`
            : ''
        }
      </g>
      ${
        sw > 0
          ? `<path d="${d}" fill="none" fill-rule="evenodd" stroke="${strokeAttr}" stroke-width="${sw}" stroke-linejoin="round" />`
          : ''
      }
    </g>`;
      }

      return `    <path${tfAttr} d="${d}" fill="${fillAttr}" fill-rule="evenodd" stroke="${strokeAttr}" stroke-width="${sw}" stroke-linejoin="round" />`;
    })
    .join('\n');

  return {
    markup: `  <g opacity="${el.style.opacity}">\n${copiesMarkup}\n  </g>`,
    rawPathD: d,
  };
}

/**
 * Generates clean, self-contained SVG markup for the entire multi-element artboard,
 * faithfully preserving Grid Map constraints, Simple 3D Extrusion, Transform Effect copies,
 * and Geometric Overlap Intersection Modes (Union, Intersect, Exclude, Subtract, Overlay, Vivid).
 */
export function buildArtboardSvgString(
  elements: CanvasElement[],
  sourceArtboardSize: number,
  outputSize: number,
  backgroundColor: string,
  gridMap?: GridMapConfig
): string {
  const visible = elements.filter((el) => el.visible);
  const defs: string[] = [];

  // Build progressive SVG scene so geometric Overlap Modes (`subtract`, `exclude`, `intersect`, `overlay`, `vivid`, `union`)
  // interact accurately with all underlying shapes!
  let sceneMarkup = '';
  const priorPaths: string[] = [];

  for (let i = 0; i < visible.length; i++) {
    const el = visible[i];
    const mode = el.overlapMode ?? 'normal';
    const hasPrior = priorPaths.length > 0;
    const { markup, rawPathD } = renderSingleElementMarkup(
      el,
      i,
      sourceArtboardSize,
      gridMap,
      defs
    );

    if (!hasPrior || mode === 'normal') {
      sceneMarkup += `\n${markup}`;
    } else if (mode === 'union') {
      // Weld silhouette seamlessly without internal seam lines
      const backStroke =
        el.style.strokeWidth > 0
          ? renderSingleElementMarkup(
              el,
              i * 10 + 1,
              sourceArtboardSize,
              gridMap,
              defs,
              'none',
              el.style.strokeColor,
              el.style.strokeWidth * 1.4
            ).markup
          : '';
      const frontSolid = renderSingleElementMarkup(
        el,
        i * 10 + 2,
        sourceArtboardSize,
        gridMap,
        defs,
        undefined,
        'none',
        0
      ).markup;
      sceneMarkup = `${backStroke}\n${sceneMarkup}\n${frontSolid}`;
    } else if (mode === 'intersect') {
      const priorClipId = `prior-clip-${i}`;
      defs.push(
        `<clipPath id="${priorClipId}">${priorPaths.map((p) => `<path d="${p}" clip-rule="evenodd" />`).join('')}</clipPath>`
      );
      sceneMarkup = `  <g clip-path="url(#${priorClipId})">\n${markup}\n  </g>`;
    } else if (mode === 'subtract') {
      const subMaskId = `sub-mask-${i}`;
      defs.push(
        `<mask id="${subMaskId}"><rect width="${sourceArtboardSize}" height="${sourceArtboardSize}" fill="white" /><path d="${rawPathD}" fill="black" fill-rule="evenodd" /></mask>`
      );
      sceneMarkup = `  <g mask="url(#${subMaskId})">\n${sceneMarkup}\n  </g>`;
    } else if (mode === 'exclude') {
      const exclPriorMask = `excl-prior-${i}`;
      const exclCurrMask = `excl-curr-${i}`;
      defs.push(
        `<mask id="${exclPriorMask}"><rect width="${sourceArtboardSize}" height="${sourceArtboardSize}" fill="white" /><path d="${rawPathD}" fill="black" fill-rule="evenodd" /></mask>`
      );
      defs.push(
        `<mask id="${exclCurrMask}"><rect width="${sourceArtboardSize}" height="${sourceArtboardSize}" fill="white" />${priorPaths.map((p) => `<path d="${p}" fill="black" fill-rule="evenodd" />`).join('')}</mask>`
      );
      sceneMarkup = `  <g mask="url(#${exclPriorMask})">\n${sceneMarkup}\n  </g>\n  <g mask="url(#${exclCurrMask})">\n${markup}\n  </g>`;
    } else if (mode === 'overlay') {
      const interClipId = `ov-clip-${i}`;
      defs.push(
        `<clipPath id="${interClipId}">${priorPaths.map((p) => `<path d="${p}" clip-rule="evenodd" />`).join('')}</clipPath>`
      );
      const ovMaskId = `ov-mask-${i}`;
      defs.push(
        `<mask id="${ovMaskId}"><rect width="${sourceArtboardSize}" height="${sourceArtboardSize}" fill="white" /><path d="${rawPathD}" fill="black" fill-rule="evenodd" /></mask>`
      );
      const sw = Math.max(1.4, sourceArtboardSize / 65).toFixed(2);
      sceneMarkup = `  <g mask="url(#${ovMaskId})">\n${sceneMarkup}\n  </g>
  ${markup}
  <g clip-path="url(#${interClipId})">
    <path d="${rawPathD}" fill="#FFFFFF" fill-opacity="0.88" fill-rule="evenodd" stroke="${escapeAttr(el.style.fillColor)}" stroke-width="${sw}" />
  </g>`;
    } else if (mode === 'vivid') {
      const vividClipId = `vivid-clip-${i}`;
      defs.push(
        `<clipPath id="${vividClipId}">${priorPaths.map((p) => `<path d="${p}" clip-rule="evenodd" />`).join('')}</clipPath>`
      );
      const sw = Math.max(1.2, sourceArtboardSize / 72).toFixed(2);
      const insetPath = shapeToSvgPath(
        el.shape,
        el.x,
        el.y,
        sourceArtboardSize * 0.42 * el.scale * 0.82,
        el.rotation,
        gridMap,
        sourceArtboardSize
      );
      sceneMarkup = `${sceneMarkup}\n${markup}
  <g clip-path="url(#${vividClipId})">
    <path d="${rawPathD}" fill="${escapeAttr(shadeHexColor(el.style.fillColor, 1.35))}" fill-opacity="0.72" fill-rule="evenodd" stroke="#FFFFFF" stroke-width="${sw}" />
    <path d="${insetPath}" fill="none" stroke="#FFFFFF" stroke-width="${sw}" stroke-dasharray="${(sourceArtboardSize / 40).toFixed(1)} ${(sourceArtboardSize / 60).toFixed(1)}" />
  </g>`;
    }

    priorPaths.push(rawPathD);
  }

  const bgRect =
    backgroundColor && backgroundColor !== 'transparent'
      ? `  <rect width="${sourceArtboardSize}" height="${sourceArtboardSize}" fill="${escapeAttr(backgroundColor)}" />\n`
      : '';

  const defsBlock = defs.length > 0 ? `  <defs>\n    ${defs.join('\n    ')}\n  </defs>\n` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${outputSize}" height="${outputSize}" viewBox="0 0 ${sourceArtboardSize} ${sourceArtboardSize}">
${defsBlock}${bgRect}${sceneMarkup}
</svg>`;
}

/**
 * Generates clean standalone SVG markup for a single batch shape item.
 */
export function buildSingleShapeSvgString(
  shape: ShapeDNA,
  style: ElementStyle,
  artboardSize: number,
  backgroundColor: string,
  rotation = 0,
  gridMap?: GridMapConfig
): string {
  const cx = artboardSize / 2;
  const cy = artboardSize / 2;
  const radiusPx = artboardSize * 0.42;
  const d = shapeToSvgPath(shape, cx, cy, radiusPx, rotation, gridMap, artboardSize);

  const defs: string[] = [];
  const bgRect =
    backgroundColor && backgroundColor !== 'transparent'
      ? `  <rect width="${artboardSize}" height="${artboardSize}" fill="${escapeAttr(backgroundColor)}" />\n`
      : '';

  if (shape.parts && shape.parts.length > 0) {
    const scaledStyle: ElementStyle = {
      ...style,
      strokeWidth:
        style.strokeWidth > 0 ? Number(((style.strokeWidth / 120) * artboardSize).toFixed(2)) : 0,
    };
    const resolved = resolveShapeParts(
      shape,
      cx,
      cy,
      radiusPx,
      rotation,
      scaledStyle,
      gridMap,
      artboardSize,
      false,
      1
    );
    if (resolved.some((p) => p.clipToOuter)) {
      defs.push(`<clipPath id="outer-clip"><path d="${d}" clip-rule="evenodd" /></clipPath>`);
    }
    const defsBlock = defs.length > 0 ? `  <defs>\n    ${defs.join('\n    ')}\n  </defs>\n` : '';
    const partNodes = resolved
      .map((part) => {
        const clipAttr = part.clipToOuter ? ` clip-path="url(#outer-clip)"` : '';
        const opAttr = part.opacity < 1 ? ` opacity="${part.opacity}"` : '';
        return `    <path d="${part.d}" fill="${escapeAttr(part.fill)}" fill-rule="${part.fillRule}" stroke="${escapeAttr(part.stroke)}" stroke-width="${part.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${opAttr}${clipAttr} />`;
      })
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${artboardSize}" height="${artboardSize}" viewBox="0 0 ${artboardSize} ${artboardSize}">
${defsBlock}${bgRect}  <g opacity="${style.opacity}">
${partNodes}
  </g>
</svg>`;
  }

  let fillAttr = style.fillColor;
  if (style.fillType === 'none') {
    fillAttr = 'none';
  } else if (style.fillType === 'gradient') {
    defs.push(renderGradientDef('g0', style));
    fillAttr = 'url(#g0)';
  }

  const scaledStroke =
    style.strokeWidth > 0 ? Number(((style.strokeWidth / 120) * artboardSize).toFixed(2)) : 0;
  const strokeAttr = scaledStroke > 0 ? escapeAttr(style.strokeColor) : 'none';
  const defsBlock = defs.length > 0 ? `  <defs>\n    ${defs.join('\n    ')}\n  </defs>\n` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${artboardSize}" height="${artboardSize}" viewBox="0 0 ${artboardSize} ${artboardSize}">
${defsBlock}${bgRect}  <path d="${d}" fill="${fillAttr}" fill-rule="evenodd" stroke="${strokeAttr}" stroke-width="${scaledStroke}" stroke-linejoin="round" opacity="${style.opacity}" />
</svg>`;
}

export async function renderSvgToRasterBlob(
  svgString: string,
  size: number,
  format: Exclude<ExportFormat, 'svg'>,
  jpgFallbackBg = '#FFFFFF'
): Promise<Blob> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG output.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable.');

    if (format === 'jpg') {
      ctx.fillStyle = jpgFallbackBg === 'transparent' ? '#FFFFFF' : jpgFallbackBg;
      ctx.fillRect(0, 0, size, size);
    }

    ctx.drawImage(img, 0, 0, size, size);

    const mime =
      format === 'png' ? 'image/png' : format === 'jpg' ? 'image/jpeg' : 'image/webp';
    const quality = format === 'png' ? undefined : 0.92;

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error('Failed to encode raster image.'));
          else resolve(blob);
        },
        mime,
        quality
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportSingleAsset(
  svgString: string,
  size: number,
  format: ExportFormat,
  filenameBase: string,
  backgroundColor: string
): Promise<void> {
  const safeBase = filenameBase.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'shapex-asset';
  if (format === 'svg') {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, `${safeBase}.svg`);
    return;
  }
  const blob = await renderSvgToRasterBlob(svgString, size, format, backgroundColor);
  triggerBlobDownload(blob, `${safeBase}.${format}`);
}

export interface ZipProgress {
  completed: number;
  total: number;
  currentFile: string;
}

export async function exportBatchZip(
  items: BatchItem[],
  config: BatchConfig,
  gridMap?: GridMapConfig,
  onProgress?: (progress: ZipProgress) => void
): Promise<void> {
  const activeItems = items.filter((item) => !item.excluded);
  if (activeItems.length === 0) return;

  const zip = new JSZip();
  const packSlug =
    (config.packName || 'shape-pack').replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'shape-pack';
  const rootFolder = zip.folder(packSlug);
  if (!rootFolder) throw new Error('Failed to initialize ZIP structure.');

  const formatFolders: Partial<Record<ExportFormat, JSZip>> = {};
  for (const fmt of config.formats) {
    const folder = rootFolder.folder(fmt);
    if (folder) formatFolders[fmt] = folder;
  }

  const totalSteps = activeItems.length * config.formats.length;
  let completed = 0;

  for (let i = 0; i < activeItems.length; i++) {
    const item = activeItems[i];
    const svgStr = buildSingleShapeSvgString(
      item.shape,
      item.style,
      config.artboardSize,
      config.backgroundColor,
      item.rotation,
      gridMap
    );

    for (const fmt of config.formats) {
      const fileName = `${item.name}.${fmt}`;
      const folder = formatFolders[fmt];
      if (!folder) continue;

      if (fmt === 'svg') {
        folder.file(fileName, svgStr);
      } else {
        const blob = await renderSvgToRasterBlob(
          svgStr,
          config.artboardSize,
          fmt,
          config.backgroundColor
        );
        folder.file(fileName, blob);
      }

      completed++;
      onProgress?.({ completed, total: totalSteps, currentFile: `${fmt}/${fileName}` });

      if (completed % 4 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  const manifest = {
    studio: 'ShapeX',
    packName: packSlug,
    exportedAt: new Date().toISOString(),
    artboardSize: `${config.artboardSize}x${config.artboardSize}px`,
    totalItems: activeItems.length,
    formats: config.formats,
    palette: config.palette,
    seed: config.seed,
    gridMap: gridMap?.enabled ? gridMap : null,
    items: activeItems.map((it) => ({
      index: it.index,
      name: it.name,
      lineage: it.shape.lineage,
      generation: it.shape.generation,
      fillColor: it.style.fillColor,
      rotation: it.rotation,
    })),
  };

  rootFolder.file('metadata.json', JSON.stringify(manifest, null, 2));
  rootFolder.file(
    'README.txt',
    [
      `ShapeX — Geometric Asset Pack (${packSlug})`,
      `================================================`,
      `Exported At    : ${new Date().toUTCString()}`,
      `Asset Count    : ${activeItems.length} pcs`,
      `Artboard Size  : ${config.artboardSize} x ${config.artboardSize} px`,
      `Export Formats : ${config.formats.map((f) => f.toUpperCase()).join(', ')}`,
      `Color Palette  : ${config.palette.join(', ')}`,
      `Generator Seed : ${config.seed}`,
      `Grid Map       : ${gridMap?.enabled ? `${gridMap.type} (${gridMap.subdivisions} divisions)` : 'Off'}`,
      ``,
      `Folder Structure:`,
      ...config.formats.map((f) => `  - ${f}/ : ${activeItems.length} .${f} files`),
      `  - metadata.json : lineage & geometric parameters`,
    ].join('\n')
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(zipBlob, `${packSlug}-${config.artboardSize}px-${dateStamp}.zip`);
}
