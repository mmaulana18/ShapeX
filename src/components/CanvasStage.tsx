import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Grid,
  Maximize2,
  Moon,
  Redo2,
  RotateCw,
  Sliders,
  Sun,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CanvasElement, GridMapConfig, GridPattern, ShapeDNA } from '../types/studio';
import { shapeToPoints, shapeToSvgPath } from '../lib/geometryEngine';
import { resolveShapeParts } from '../lib/mathCompositionEngine';
import {
  build3DExtrudeFaces,
  buildGridOverlayPath,
  computeTransformInstances,
  shadeHexColor,
} from '../lib/gridAnd3DEngine';
import { ARTBOARD_SIZE_OPTIONS } from '../lib/performanceGuard';

interface CanvasStageProps {
  elements: CanvasElement[];
  selectedElementId: string | null;
  artboardSize: number;
  artboardBg: string;
  gridPattern: GridPattern;
  gridMap: GridMapConfig;
  theme: 'light' | 'dark';
  canUndo: boolean;
  canRedo: boolean;
  onSelectElement: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<CanvasElement>, commit?: boolean) => void;
  onDeleteSelected: () => void;
  onDropNewShape: (shape: ShapeDNA, x: number, y: number) => void;
  onDropBreedOnElement: (targetElementId: string, droppedShape: ShapeDNA) => void;
  onChangeArtboardSize: (size: number) => void;
  onChangeArtboardBg: (bg: string) => void;
  onToggleGridMap: () => void;
  onOpenTransformEffect: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleTheme: () => void;
}

type DragAction =
  | { type: 'move'; id: string; startClientX: number; startClientY: number; origX: number; origY: number }
  | { type: 'scale'; id: string; centerScreenX: number; centerScreenY: number; startDist: number; origScale: number }
  | { type: 'rotate'; id: string; centerScreenX: number; centerScreenY: number; startAngle: number; origRot: number }
  | { type: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number };

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 4.0;

export const CanvasStage: React.FC<CanvasStageProps> = ({
  elements,
  selectedElementId,
  artboardSize,
  artboardBg,
  gridPattern,
  gridMap,
  theme,
  canUndo,
  canRedo,
  onSelectElement,
  onUpdateElement,
  onDeleteSelected,
  onDropNewShape,
  onDropBreedOnElement,
  onChangeArtboardSize,
  onChangeArtboardBg,
  onToggleGridMap,
  onOpenTransformEffect,
  onUndo,
  onRedo,
  onToggleTheme,
}) => {
  const [zoom, setZoom] = useState(1.0); // 1.0 = 100% (320px visual artboard)
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [snapCenter, setSnapCenter] = useState(true);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [isDragOverStage, setIsDragOverStage] = useState(false);
  const [breedHoverId, setBreedHoverId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const pinchDistRef = useRef<number | null>(null);

  const baseVisualPx = 330;
  const displayPx = Math.round(baseVisualPx * zoom);
  const pxPerUnit = displayPx / artboardSize;

  const clampZoom = (val: number) =>
    Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, val)).toFixed(2));

  // Keyboard shortcuts for Zoom (+, -, 0) and Space-to-Pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
        return;
      }

      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setZoom((z) => clampZoom(z + 0.15));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((z) => clampZoom(z - 0.15));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1.0);
        setPan({ x: 0, y: 0 });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceDown(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Native wheel listener with passive:false for smooth trackpad pinch / Ctrl+Wheel zoom
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const handleWheel = (e: WheelEvent) => {
      // Trackpad pinch fires wheel with ctrlKey=true; also support Cmd/Alt+Wheel or direct zoom wheel
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        const delta = -e.deltaY * 0.0045;
        setZoom((z) => clampZoom(z + delta));
      } else {
        // Regular two-finger scroll pans smoothly when zoomed in, or zooms gently with Shift
        if (e.shiftKey) {
          e.preventDefault();
          const delta = -e.deltaY * 0.003;
          setZoom((z) => clampZoom(z + delta));
        } else if (zoom > 1.05 || pan.x !== 0 || pan.y !== 0) {
          e.preventDefault();
          setPan((p) => ({ x: p.x - e.deltaX * 0.7, y: p.y - e.deltaY * 0.7 }));
        }
      }
    };

    vp.addEventListener('wheel', handleWheel, { passive: false });
    return () => vp.removeEventListener('wheel', handleWheel);
  }, [zoom, pan.x, pan.y]);

  // Pointer drag interactions (move, scale, rotate, pan)
  useEffect(() => {
    if (!dragAction) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (dragAction.type === 'pan') {
        setPan({
          x: dragAction.origPanX + (e.clientX - dragAction.startClientX),
          y: dragAction.origPanY + (e.clientY - dragAction.startClientY),
        });
        return;
      }

      if (dragAction.type === 'move') {
        const dx = (e.clientX - dragAction.startClientX) / pxPerUnit;
        const dy = (e.clientY - dragAction.startClientY) / pxPerUnit;
        let nextX = dragAction.origX + dx;
        let nextY = dragAction.origY + dy;

        const center = artboardSize / 2;
        const snapThreshold = artboardSize * 0.035;
        let snapV = false;
        let snapH = false;

        if (snapCenter) {
          if (Math.abs(nextX - center) < snapThreshold) {
            nextX = center;
            snapV = true;
          }
          if (Math.abs(nextY - center) < snapThreshold) {
            nextY = center;
            snapH = true;
          }
        }

        setGuides({ v: snapV, h: snapH });
        onUpdateElement(
          dragAction.id,
          { x: Number(nextX.toFixed(1)), y: Number(nextY.toFixed(1)) },
          false
        );
      } else if (dragAction.type === 'scale') {
        const dist = Math.hypot(
          e.clientX - dragAction.centerScreenX,
          e.clientY - dragAction.centerScreenY
        );
        const factor = dist / Math.max(12, dragAction.startDist);
        const nextScale = Math.max(0.15, Math.min(2.2, dragAction.origScale * factor));
        onUpdateElement(dragAction.id, { scale: Number(nextScale.toFixed(2)) }, false);
      } else if (dragAction.type === 'rotate') {
        const angle =
          (Math.atan2(
            e.clientY - dragAction.centerScreenY,
            e.clientX - dragAction.centerScreenX
          ) *
            180) /
          Math.PI;
        let nextRot = Math.round(dragAction.origRot + (angle - dragAction.startAngle));
        if (e.shiftKey) {
          nextRot = Math.round(nextRot / 15) * 15;
        }
        nextRot = ((nextRot % 360) + 360) % 360;
        onUpdateElement(dragAction.id, { rotation: nextRot }, false);
      }
    };

    const handlePointerUp = () => {
      setGuides({ v: false, h: false });
      if (dragAction.type !== 'pan') {
        const target = elements.find((el) => el.id === dragAction.id);
        if (target) {
          onUpdateElement(
            target.id,
            { x: target.x, y: target.y, scale: target.scale, rotation: target.rotation },
            true
          );
        }
      }
      setDragAction(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragAction, pxPerUnit, artboardSize, snapCenter, onUpdateElement, elements]);

  // Two-finger Touch Pinch-to-Zoom
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(10, pinchDistRef.current);
      pinchDistRef.current = dist;
      setZoom((z) => clampZoom(z * ratio));
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const getArtboardPointFromClient = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: artboardSize / 2, y: artboardSize / 2 };
    const x = ((clientX - rect.left) / rect.width) * artboardSize;
    const y = ((clientY - rect.top) / rect.height) * artboardSize;
    return {
      x: Number(Math.max(0, Math.min(artboardSize, x)).toFixed(1)),
      y: Number(Math.max(0, Math.min(artboardSize, y)).toFixed(1)),
    };
  };

  const findHitElement = (x: number, y: number): CanvasElement | null => {
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (!el.visible) continue;
      const hitRadius = artboardSize * 0.42 * el.scale;
      if (Math.hypot(x - el.x, y - el.y) <= hitRadius) {
        return el;
      }
    }
    return null;
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('application/x-shapex-shape')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOverStage(true);
    const pt = getArtboardPointFromClient(e.clientX, e.clientY);
    const hit = findHitElement(pt.x, pt.y);
    setBreedHoverId(hit ? hit.id : null);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragOverStage(false);
      setBreedHoverId(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverStage(false);
    setBreedHoverId(null);

    const raw = e.dataTransfer.getData('application/x-shapex-shape');
    if (!raw) return;
    try {
      const shape = JSON.parse(raw) as ShapeDNA;
      const pt = getArtboardPointFromClient(e.clientX, e.clientY);
      const hit = findHitElement(pt.x, pt.y);
      if (hit) {
        onDropBreedOnElement(hit.id, shape);
      } else {
        onDropNewShape(shape, pt.x, pt.y);
      }
    } catch {
      // Ignore malformed drop
    }
  };

  const handleViewportPointerDown = (e: React.PointerEvent) => {
    if (spaceDown || e.button === 1) {
      e.preventDefault();
      setDragAction({
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
    }
  };

  const startElementMove = (e: React.PointerEvent, el: CanvasElement) => {
    if (spaceDown || e.button === 1) return;
    e.stopPropagation();
    onSelectElement(el.id);
    if (el.locked) return;
    setDragAction({
      type: 'move',
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
    });
  };

  const startElementScale = (e: React.PointerEvent, el: CanvasElement) => {
    e.stopPropagation();
    if (el.locked) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const centerScreenX = rect.left + (el.x / artboardSize) * rect.width;
    const centerScreenY = rect.top + (el.y / artboardSize) * rect.height;
    const startDist = Math.hypot(e.clientX - centerScreenX, e.clientY - centerScreenY);
    setDragAction({
      type: 'scale',
      id: el.id,
      centerScreenX,
      centerScreenY,
      startDist,
      origScale: el.scale,
    });
  };

  const startElementRotate = (e: React.PointerEvent, el: CanvasElement) => {
    e.stopPropagation();
    if (el.locked) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const centerScreenX = rect.left + (el.x / artboardSize) * rect.width;
    const centerScreenY = rect.top + (el.y / artboardSize) * rect.height;
    const startAngle =
      (Math.atan2(e.clientY - centerScreenY, e.clientX - centerScreenX) * 180) / Math.PI;
    setDragAction({
      type: 'rotate',
      id: el.id,
      centerScreenX,
      centerScreenY,
      startAngle,
      origRot: el.rotation,
    });
  };

  const gridOverlayPath = useMemo(() => {
    if (!gridMap.enabled || !gridMap.showOverlay) return '';
    return buildGridOverlayPath(gridMap, artboardSize);
  }, [gridMap, artboardSize]);

  // Precompute SVG paths & 3D faces for visible elements so Overlap Modes can reference prior geometry cleanly
  const preparedElements = useMemo(() => {
    return elements
      .filter((el) => el.visible)
      .map((el) => {
        const radiusPx = artboardSize * 0.42 * el.scale;
        const pathD = shapeToSvgPath(
          el.shape,
          el.x,
          el.y,
          radiusPx,
          el.rotation,
          gridMap,
          artboardSize
        );
        const insetPathD = shapeToSvgPath(
          el.shape,
          el.x,
          el.y,
          radiusPx * 0.82,
          el.rotation,
          gridMap,
          artboardSize
        );
        const extrudeFaces = el.extrude3D?.enabled
          ? build3DExtrudeFaces(
              shapeToPoints(el.shape, el.x, el.y, radiusPx, el.rotation, gridMap, artboardSize),
              el.x,
              el.y,
              el.extrude3D,
              artboardSize
            )
          : null;
        const instances = computeTransformInstances(el, artboardSize);
        const hasParts = Boolean(el.shape.parts && el.shape.parts.length > 0);
        const resolvedParts = hasParts
          ? resolveShapeParts(
              el.shape,
              el.x,
              el.y,
              radiusPx,
              el.rotation,
              el.style,
              gridMap,
              artboardSize,
              false,
              1
            )
          : null;
        return { el, radiusPx, pathD, insetPathD, extrudeFaces, instances, resolvedParts };
      });
  }, [elements, artboardSize, gridMap]);

  const renderElementNode = (
    item: (typeof preparedElements)[number],
    overrideStrokeNone = false
  ) => {
    const { el, radiusPx, pathD, extrudeFaces, instances } = item;
    const fill =
      el.style.fillType === 'none'
        ? 'none'
        : el.style.fillType === 'gradient'
        ? `url(#el-grad-${el.id})`
        : el.style.fillColor;
    const isHoveredForBreed = breedHoverId === el.id;

    return (
      <g
        key={`node-${el.id}-${overrideStrokeNone ? 'ns' : 'std'}`}
        onPointerDown={(e) => startElementMove(e, el)}
        onClick={(e) => {
          e.stopPropagation();
          onSelectElement(el.id);
        }}
        className={spaceDown ? 'cursor-grab' : el.locked ? 'cursor-default' : 'cursor-move'}
        opacity={el.style.opacity}
      >
        {instances.map((inst) => {
          const strokeW = overrideStrokeNone
            ? 0
            : el.style.strokeWidth > 0
            ? el.style.strokeWidth * inst.strokeScale
            : 0;

          if (extrudeFaces) {
            const wireStroke =
              el.style.strokeWidth > 0
                ? el.style.strokeColor
                : el.extrude3D.style === 'wireframe'
                ? theme === 'dark'
                  ? '#111318'
                  : '#18181B'
                : shadeHexColor(el.style.fillColor, 0.52);
            const wireW = Math.max(1.1, (el.style.strokeWidth || artboardSize / 78) * inst.strokeScale);

            return (
              <g key={inst.key} transform={inst.svgTransform || undefined}>
                {extrudeFaces.map((face, fIdx) => {
                  let fFill = fill;
                  if (el.extrude3D.style === 'wireframe') {
                    fFill = face.isTop
                      ? '#FFFFFF'
                      : shadeHexColor('#E5E7EB', Math.max(0.84, face.shade));
                  } else if (el.extrude3D.style === 'slices') {
                    fFill =
                      el.style.fillType === 'none'
                        ? 'none'
                        : shadeHexColor(el.style.fillColor, face.shade);
                  } else if (el.style.fillType === 'solid') {
                    fFill = shadeHexColor(el.style.fillColor, face.shade);
                  }
                  return (
                    <path
                      key={fIdx}
                      d={face.d}
                      fill={fFill}
                      stroke={wireStroke}
                      strokeWidth={wireW}
                      strokeLinejoin="round"
                    />
                  );
                })}
              </g>
            );
          }

          if (el.imageFillUrl) {
            const box = radiusPx * 2.15 * (el.imageFillScale ?? 1);
            return (
              <g key={inst.key} transform={inst.svgTransform || undefined}>
                <g clipPath={`url(#el-clip-${el.id})`}>
                  <image
                    href={el.imageFillUrl}
                    x={el.x - box / 2}
                    y={el.y - box / 2}
                    width={box}
                    height={box}
                    preserveAspectRatio="xMidYMid slice"
                  />
                  {el.imageTint && (el.imageTintOpacity ?? 0) > 0 && (
                    <rect
                      x={el.x - box / 2}
                      y={el.y - box / 2}
                      width={box}
                      height={box}
                      fill={el.imageTint}
                      opacity={el.imageTintOpacity}
                    />
                  )}
                </g>
                {strokeW > 0 && (
                  <path
                    d={pathD}
                    fill="none"
                    fillRule="evenodd"
                    stroke={el.style.strokeColor}
                    strokeWidth={strokeW}
                    strokeLinejoin="round"
                  />
                )}
              </g>
            );
          }

          if (item.resolvedParts && item.resolvedParts.length > 0) {
            return (
              <g key={inst.key} transform={inst.svgTransform || undefined}>
                {item.resolvedParts.map((part, pIdx) => (
                  <path
                    key={pIdx}
                    d={part.d}
                    fill={part.fill}
                    fillRule={part.fillRule}
                    stroke={overrideStrokeNone ? 'none' : part.stroke}
                    strokeWidth={
                      overrideStrokeNone ? 0 : Number((part.strokeWidth * inst.strokeScale).toFixed(2))
                    }
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={part.opacity}
                    clipPath={part.clipToOuter ? `url(#el-outer-clip-${el.id})` : undefined}
                  />
                ))}
              </g>
            );
          }

          return (
            <path
              key={inst.key}
              transform={inst.svgTransform || undefined}
              d={pathD}
              fill={fill}
              fillRule="evenodd"
              stroke={strokeW > 0 ? el.style.strokeColor : 'none'}
              strokeWidth={strokeW}
              strokeLinejoin="round"
            />
          );
        })}

        {isHoveredForBreed && (
          <path
            d={pathD}
            fill="var(--accent)"
            fillOpacity={0.22}
            stroke="var(--accent)"
            strokeWidth={Math.max(1.5, artboardSize / 70)}
            strokeDasharray={`${artboardSize / 35} ${artboardSize / 45}`}
          />
        )}
      </g>
    );
  };

  // Recursive geometric scene composition applying Union, Intersect, Exclude, Subtract, Overlay, Vivid
  const composedScene = useMemo(() => {
    let acc: React.ReactNode = null;

    for (let i = 0; i < preparedElements.length; i++) {
      const item = preparedElements[i];
      const mode = item.el.overlapMode ?? 'normal';
      const hasPrior = i > 0;

      if (!hasPrior || mode === 'normal') {
        acc = (
          <React.Fragment key={`scene-${item.el.id}`}>
            {acc}
            {renderElementNode(item)}
          </React.Fragment>
        );
      } else if (mode === 'union') {
        const strokeBack =
          item.el.style.strokeWidth > 0 ? (
            <path
              d={item.pathD}
              fill="none"
              fillRule="evenodd"
              stroke={item.el.style.strokeColor}
              strokeWidth={item.el.style.strokeWidth * 1.4}
              strokeLinejoin="round"
            />
          ) : null;
        acc = (
          <React.Fragment key={`scene-${item.el.id}`}>
            {strokeBack}
            {acc}
            {renderElementNode(item, true)}
          </React.Fragment>
        );
      } else if (mode === 'intersect') {
        acc = (
          <g key={`scene-${item.el.id}`} clipPath={`url(#ov-prior-clip-${i})`}>
            {renderElementNode(item)}
          </g>
        );
      } else if (mode === 'subtract') {
        acc = (
          <g key={`scene-${item.el.id}`}>
            <g mask={`url(#ov-sub-mask-${i})`}>{acc}</g>
            {/* Interactive ghost hit target so user can still drag & adjust the subtracting shape */}
            <path
              d={item.pathD}
              fill="transparent"
              stroke={selectedElementId === item.el.id ? 'var(--accent)' : 'none'}
              strokeWidth={artboardSize / 90}
              strokeDasharray={`${artboardSize / 45} ${artboardSize / 45}`}
              onPointerDown={(e) => startElementMove(e, item.el)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectElement(item.el.id);
              }}
              className="cursor-move"
            />
          </g>
        );
      } else if (mode === 'exclude') {
        acc = (
          <g key={`scene-${item.el.id}`}>
            <g mask={`url(#ov-sub-mask-${i})`}>{acc}</g>
            <g mask={`url(#ov-excl-curr-mask-${i})`}>{renderElementNode(item)}</g>
          </g>
        );
      } else if (mode === 'overlay') {
        const sw = Math.max(1.4, artboardSize / 65);
        acc = (
          <g key={`scene-${item.el.id}`}>
            <g mask={`url(#ov-sub-mask-${i})`}>{acc}</g>
            {renderElementNode(item)}
            <g clipPath={`url(#ov-prior-clip-${i})`} pointerEvents="none">
              <path
                d={item.pathD}
                fill="#FFFFFF"
                fillOpacity={0.88}
                fillRule="evenodd"
                stroke={item.el.style.fillColor}
                strokeWidth={sw}
              />
            </g>
          </g>
        );
      } else if (mode === 'vivid') {
        const sw = Math.max(1.2, artboardSize / 72);
        acc = (
          <g key={`scene-${item.el.id}`}>
            {acc}
            {renderElementNode(item)}
            <g clipPath={`url(#ov-prior-clip-${i})`} pointerEvents="none">
              <path
                d={item.pathD}
                fill={shadeHexColor(item.el.style.fillColor, 1.35)}
                fillOpacity={0.72}
                fillRule="evenodd"
                stroke="#FFFFFF"
                strokeWidth={sw}
              />
              <path
                d={item.insetPathD}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={sw}
                strokeDasharray={`${(artboardSize / 40).toFixed(1)} ${(artboardSize / 60).toFixed(1)}`}
              />
            </g>
          </g>
        );
      }
    }

    return acc;
  }, [preparedElements, selectedElementId, artboardSize, breedHoverId, spaceDown, theme]);

  const bgPatternClass =
    gridPattern === 'dots'
      ? 'canvas-bg-dots'
      : gridPattern === 'grid'
      ? 'canvas-bg-grid'
      : 'canvas-bg-plain';

  const selectedEl = elements.find((el) => el.id === selectedElementId) ?? null;

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 relative">
      {/* Studio Canvas Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-white/95 dark:bg-[#13161B]/95 border-b border-neutral-200 dark:border-[#252A33] z-10 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D] disabled:opacity-30 transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D] disabled:opacity-30 transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <span className="w-px h-4 bg-neutral-200 dark:bg-[#252A33] mx-1" aria-hidden="true" />

          {/* Artboard Dimension Picker */}
          <label className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
            <span>Artboard</span>
            <select
              value={artboardSize}
              onChange={(e) => onChangeArtboardSize(Number(e.target.value))}
              className="font-mono-num text-xs font-medium text-neutral-900 dark:text-neutral-100 bg-neutral-100 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-md px-2 py-1 focus:outline-none focus:border-[var(--accent)]"
            >
              {ARTBOARD_SIZE_OPTIONS.map((opt) => (
                <option key={opt.size} value={opt.size}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Artboard Background Quick Swatches */}
          <div className="flex items-center gap-1 ml-1">
            {(
              [
                { value: 'transparent', title: 'Transparent background' },
                { value: '#FFFFFF', title: 'White background' },
                { value: '#0F172A', title: 'Dark slate background' },
              ] as const
            ).map((bg) => (
              <button
                key={bg.value}
                type="button"
                title={bg.title}
                onClick={() => onChangeArtboardBg(bg.value)}
                className={`w-5 h-5 rounded border transition-transform ${
                  artboardBg === bg.value
                    ? 'border-[var(--accent)] scale-110 ring-1 ring-[var(--accent)]'
                    : 'border-neutral-300 dark:border-[#343B47]'
                } ${bg.value === 'transparent' ? 'checkerboard-light' : ''}`}
                style={bg.value !== 'transparent' ? { backgroundColor: bg.value } : undefined}
              />
            ))}
          </div>

          <span className="w-px h-4 bg-neutral-200 dark:bg-[#252A33] mx-1" aria-hidden="true" />

          {/* Grid Map Quick Toggle */}
          <button
            type="button"
            onClick={onToggleGridMap}
            title="Toggle Breeding Grid Map constraint ON/OFF"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
              gridMap.enabled
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                : 'border-neutral-200 dark:border-[#2A303B] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#1F242D]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>
              Grid Map: {gridMap.enabled ? `${gridMap.type}${gridMap.pixelPerfect ? ' · Pixel Perfect' : ''}` : 'Off'}
            </span>
          </button>

          {/* Illustrator-style Transform Effect Trigger */}
          {selectedEl && (
            <button
              type="button"
              onClick={onOpenTransformEffect}
              title="Open Illustrator-style Transform Effect dialog"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                selectedEl.transformEffect?.enabled
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                  : 'border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>
                Transform
                {selectedEl.transformEffect?.enabled && selectedEl.transformEffect.copies > 0
                  ? ` (${selectedEl.transformEffect.copies})`
                  : ''}
              </span>
            </button>
          )}
        </div>

        {/* Right Zoom & Canvas Utilities */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSnapCenter((s) => !s)}
            title="Center alignment snap"
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
              snapCenter
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#1F242D]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Snap</span>
          </button>

          <span className="w-px h-4 bg-neutral-200 dark:bg-[#252A33] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z - 0.15))}
            title="Zoom Out (- or Pinch)"
            className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span
            title="Use +/- keys, Ctrl+Wheel, or trackpad pinch to zoom"
            className="font-mono-num text-xs text-neutral-700 dark:text-neutral-300 w-11 text-center"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z + 0.15))}
            title="Zoom In (+ or Pinch)"
            className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1.0);
              setPan({ x: 0, y: 0 });
            }}
            title="Reset Zoom & Pan (0)"
            className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {selectedEl && (
            <>
              <span className="w-px h-4 bg-neutral-200 dark:bg-[#252A33] mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={onDeleteSelected}
                title="Delete selected object (Del)"
                className="p-1.5 rounded-md text-neutral-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <span className="w-px h-4 bg-neutral-200 dark:bg-[#252A33] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1F242D] transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Infinite-Feel Artboard Viewport */}
      <div
        ref={viewportRef}
        onClick={() => onSelectElement(null)}
        onPointerDown={handleViewportPointerDown}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex-1 min-h-0 overflow-hidden flex items-center justify-center p-8 relative select-none ${bgPatternClass} ${
          spaceDown ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div
          style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0)` }}
          className="relative flex flex-col items-center will-change-transform"
        >
          <div className="w-full flex items-center justify-between mb-2 px-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 gap-4">
            <span className="font-mono-num whitespace-nowrap">
              Artboard · {artboardSize} × {artboardSize} px
            </span>
            {breedHoverId ? (
              <span className="font-medium text-[var(--accent)] whitespace-nowrap">
                Drop to breed shapes
              </span>
            ) : isDragOverStage ? (
              <span className="font-medium text-[var(--accent)] whitespace-nowrap">
                Drop to place on artboard
              </span>
            ) : (
              <span className="truncate">
                Pinch or Ctrl+Scroll to zoom · Space+Drag to pan
              </span>
            )}
          </div>

          <div
            style={{ width: displayPx, height: displayPx }}
            className={`relative rounded-sm shadow-lg transition-shadow ${
              isDragOverStage
                ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-neutral-100 dark:ring-offset-[#0B0D10]'
                : 'ring-1 ring-neutral-300 dark:ring-[#2E3440]'
            } ${
              artboardBg === 'transparent'
                ? theme === 'dark'
                  ? 'checkerboard-dark'
                  : 'checkerboard-light'
                : ''
            }`}
          >
            <svg
              ref={svgRef}
              width={displayPx}
              height={displayPx}
              viewBox={`0 0 ${artboardSize} ${artboardSize}`}
              className="block w-full h-full overflow-visible select-none"
            >
              <defs>
                {preparedElements.map((item, idx) => {
                  const { el, pathD } = item;
                  const rad = (el.style.gradientAngle * Math.PI) / 180;
                  const x1 = `${(50 - Math.cos(rad) * 50).toFixed(1)}%`;
                  const y1 = `${(50 - Math.sin(rad) * 50).toFixed(1)}%`;
                  const x2 = `${(50 + Math.cos(rad) * 50).toFixed(1)}%`;
                  const y2 = `${(50 + Math.sin(rad) * 50).toFixed(1)}%`;
                  const priorSlice = preparedElements.slice(0, idx);

                  return (
                    <React.Fragment key={`defs-${el.id}`}>
                      {el.style.fillType === 'gradient' && (
                        <linearGradient id={`el-grad-${el.id}`} x1={x1} y1={y1} x2={x2} y2={y2}>
                          <stop offset="0%" stopColor={el.style.fillColor} />
                          <stop offset="100%" stopColor={el.style.gradientColor2} />
                        </linearGradient>
                      )}
                      {el.imageFillUrl && (
                        <clipPath id={`el-clip-${el.id}`}>
                          <path d={pathD} clipRule="evenodd" />
                        </clipPath>
                      )}
                      {item.resolvedParts && item.resolvedParts.some((p) => p.clipToOuter) && (
                        <clipPath id={`el-outer-clip-${el.id}`}>
                          <path d={pathD} clipRule="evenodd" />
                        </clipPath>
                      )}
                      {idx > 0 && (
                        <>
                          <clipPath id={`ov-prior-clip-${idx}`}>
                            {priorSlice.map((p) => (
                              <path key={`pc-${p.el.id}`} d={p.pathD} clipRule="evenodd" />
                            ))}
                          </clipPath>
                          <mask id={`ov-sub-mask-${idx}`}>
                            <rect
                              x={0}
                              y={0}
                              width={artboardSize}
                              height={artboardSize}
                              fill="white"
                            />
                            <path d={pathD} fill="black" fillRule="evenodd" />
                          </mask>
                          <mask id={`ov-excl-curr-mask-${idx}`}>
                            <rect
                              x={0}
                              y={0}
                              width={artboardSize}
                              height={artboardSize}
                              fill="white"
                            />
                            {priorSlice.map((p) => (
                              <path
                                key={`em-${p.el.id}`}
                                d={p.pathD}
                                fill="black"
                                fillRule="evenodd"
                              />
                            ))}
                          </mask>
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
                <clipPath id="artboard-bounds">
                  <rect x={0} y={0} width={artboardSize} height={artboardSize} />
                </clipPath>
              </defs>

              {/* Solid Artboard Background */}
              {artboardBg !== 'transparent' && (
                <rect x={0} y={0} width={artboardSize} height={artboardSize} fill={artboardBg} />
              )}

              {/* Clipped Artboard Contents */}
              <g clipPath="url(#artboard-bounds)">
                {composedScene}

                {/* Architectural Blueprint Breeding Grid Map Overlay */}
                {gridMap.enabled && gridMap.showOverlay && gridOverlayPath && (
                  <path
                    d={gridOverlayPath}
                    fill="none"
                    stroke="var(--accent)"
                    strokeOpacity={theme === 'dark' ? 0.42 : 0.34}
                    strokeWidth={Math.max(0.45, (artboardSize / displayPx) * 0.85)}
                    pointerEvents="none"
                  />
                )}
              </g>

              {/* Magnetic Center Alignment Guides */}
              {guides.v && (
                <line
                  x1={artboardSize / 2}
                  y1={0}
                  x2={artboardSize / 2}
                  y2={artboardSize}
                  stroke="var(--accent)"
                  strokeWidth={artboardSize / displayPx}
                  strokeDasharray={`${(artboardSize / displayPx) * 4} ${(artboardSize / displayPx) * 3}`}
                  pointerEvents="none"
                />
              )}
              {guides.h && (
                <line
                  x1={0}
                  y1={artboardSize / 2}
                  x2={artboardSize}
                  y2={artboardSize / 2}
                  stroke="var(--accent)"
                  strokeWidth={artboardSize / displayPx}
                  strokeDasharray={`${(artboardSize / displayPx) * 4} ${(artboardSize / displayPx) * 3}`}
                  pointerEvents="none"
                />
              )}

              {/* Selection Transform Box + Scale & Rotate Handles */}
              {selectedEl && selectedEl.visible && !selectedEl.locked && (() => {
                const r = artboardSize * 0.42 * selectedEl.scale;
                const inv = artboardSize / displayPx;
                const handleR = 5 * inv;
                const rotOffset = 18 * inv;
                return (
                  <g pointerEvents="none">
                    <rect
                      x={selectedEl.x - r}
                      y={selectedEl.y - r}
                      width={r * 2}
                      height={r * 2}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth={1.25 * inv}
                    />
                    <line
                      x1={selectedEl.x}
                      y1={selectedEl.y - r}
                      x2={selectedEl.x}
                      y2={selectedEl.y - r - rotOffset}
                      stroke="var(--accent)"
                      strokeWidth={1.25 * inv}
                    />
                    <circle
                      cx={selectedEl.x}
                      cy={selectedEl.y - r - rotOffset}
                      r={handleR * 1.15}
                      fill="#FFFFFF"
                      stroke="var(--accent)"
                      strokeWidth={1.5 * inv}
                      pointerEvents="auto"
                      className="cursor-grab"
                      onPointerDown={(e) => startElementRotate(e, selectedEl)}
                    />
                    {[
                      [selectedEl.x - r, selectedEl.y - r],
                      [selectedEl.x + r, selectedEl.y - r],
                      [selectedEl.x - r, selectedEl.y + r],
                      [selectedEl.x + r, selectedEl.y + r],
                    ].map(([hx, hy], idx) => (
                      <rect
                        key={idx}
                        x={hx - handleR}
                        y={hy - handleR}
                        width={handleR * 2}
                        height={handleR * 2}
                        rx={1.5 * inv}
                        fill="#FFFFFF"
                        stroke="var(--accent)"
                        strokeWidth={1.5 * inv}
                        pointerEvents="auto"
                        className="cursor-nwse-resize"
                        onPointerDown={(e) => startElementScale(e, selectedEl)}
                      />
                    ))}
                  </g>
                );
              })()}
            </svg>
          </div>

          {selectedEl && (
            <div className="mt-2.5 flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-num">
              <span>{selectedEl.name}</span>
              <span aria-hidden="true">·</span>
              <span>X {Math.round(selectedEl.x)}</span>
              <span>Y {Math.round(selectedEl.y)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <RotateCw className="w-3 h-3" />
                {Math.round(selectedEl.rotation)}°
              </span>
              <span aria-hidden="true">·</span>
              <span>{Math.round(selectedEl.scale * 100)}%</span>
              {selectedEl.overlapMode !== 'normal' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--accent)] capitalize">{selectedEl.overlapMode}</span>
                </>
              )}
              {selectedEl.extrude3D?.enabled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--accent)]">3D {selectedEl.extrude3D.style}</span>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
