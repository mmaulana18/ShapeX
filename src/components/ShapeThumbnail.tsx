import React, { useMemo } from 'react';
import type { ElementStyle, GridMapConfig, ShapeDNA } from '../types/studio';
import { shapeToSvgPath } from '../lib/geometryEngine';
import { resolveShapeParts } from '../lib/mathCompositionEngine';

interface ShapeThumbnailProps {
  shape: ShapeDNA;
  size?: number;
  style?: Partial<ElementStyle>;
  rotation?: number;
  gridMap?: GridMapConfig;
  className?: string;
  useCurrentColor?: boolean;
}

export const ShapeThumbnail: React.FC<ShapeThumbnailProps> = ({
  shape,
  size = 48,
  style,
  rotation = 0,
  gridMap,
  className = '',
  useCurrentColor = false,
}) => {
  const pathD = useMemo(
    () => shapeToSvgPath(shape, 50, 50, 42, rotation, gridMap, 100),
    [shape, rotation, gridMap]
  );

  const hasParts = Boolean(shape.parts && shape.parts.length > 0);
  const resolvedParts = useMemo(
    () =>
      hasParts
        ? resolveShapeParts(shape, 50, 50, 42, rotation, style, gridMap, 100, useCurrentColor, 1)
        : [],
    [hasParts, shape, rotation, style, gridMap, useCurrentColor]
  );

  const safeId = useMemo(
    () => shape.id.replace(/[^a-zA-Z0-9]/g, '') + '-' + Math.round(rotation),
    [shape.id, rotation]
  );
  const gradId = `thumb-grad-${safeId}`;
  const clipId = `thumb-clip-${safeId}`;

  const fillType = style?.fillType ?? 'solid';
  const fillColor = style?.fillColor ?? 'var(--accent)';
  const grad2 = style?.gradientColor2 ?? '#0EA5E9';
  const gradAngle = style?.gradientAngle ?? 135;
  const strokeWidth = style?.strokeWidth ?? 0;
  const strokeColor = style?.strokeColor ?? 'currentColor';
  const opacity = style?.opacity ?? 1;

  const rad = (gradAngle * Math.PI) / 180;
  const x1 = `${(50 - Math.cos(rad) * 50).toFixed(1)}%`;
  const y1 = `${(50 - Math.sin(rad) * 50).toFixed(1)}%`;
  const x2 = `${(50 + Math.cos(rad) * 50).toFixed(1)}%`;
  const y2 = `${(50 + Math.sin(rad) * 50).toFixed(1)}%`;

  const resolvedFill = useCurrentColor
    ? 'currentColor'
    : fillType === 'none'
    ? 'none'
    : fillType === 'gradient'
    ? `url(#${gradId})`
    : fillColor;

  const needsOuterClip = resolvedParts.some((p) => p.clipToOuter);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
    >
      <defs>
        {!useCurrentColor && fillType === 'gradient' && !hasParts && (
          <linearGradient id={gradId} x1={x1} y1={y1} x2={x2} y2={y2}>
            <stop offset="0%" stopColor={fillColor} />
            <stop offset="100%" stopColor={grad2} />
          </linearGradient>
        )}
        {needsOuterClip && (
          <clipPath id={clipId}>
            <path d={pathD} clipRule="evenodd" />
          </clipPath>
        )}
      </defs>

      {hasParts ? (
        <g opacity={opacity}>
          {resolvedParts.map((part, idx) => (
            <path
              key={idx}
              d={part.d}
              fill={part.fill}
              fillRule={part.fillRule}
              stroke={part.stroke}
              strokeWidth={part.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={part.opacity}
              clipPath={part.clipToOuter ? `url(#${clipId})` : undefined}
            />
          ))}
        </g>
      ) : (
        <path
          d={pathD}
          fill={resolvedFill}
          fillRule="evenodd"
          stroke={!useCurrentColor && strokeWidth > 0 ? strokeColor : 'none'}
          strokeWidth={!useCurrentColor && strokeWidth > 0 ? Math.max(1.5, strokeWidth * 0.85) : 0}
          strokeLinejoin="round"
          opacity={opacity}
        />
      )}
    </svg>
  );
};
