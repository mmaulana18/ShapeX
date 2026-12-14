import React, { useEffect, useRef, useState } from 'react';
import { Link2, Link2Off, RotateCcw, X } from 'lucide-react';
import type { AnchorPoint, TransformEffectConfig } from '../types/studio';
import { DEFAULT_TRANSFORM_EFFECT } from '../lib/gridAnd3DEngine';

interface TransformEffectModalProps {
  open: boolean;
  value: TransformEffectConfig;
  elementName: string;
  onLivePreview: (next: TransformEffectConfig) => void;
  onConfirm: (next: TransformEffectConfig) => void;
  onCancel: (original: TransformEffectConfig) => void;
}

const ANCHOR_POINTS: AnchorPoint[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];

export const TransformEffectModal: React.FC<TransformEffectModalProps> = ({
  open,
  value,
  elementName,
  onLivePreview,
  onConfirm,
  onCancel,
}) => {
  const [draft, setDraft] = useState<TransformEffectConfig>(value);
  const [previewOn, setPreviewOn] = useState(true);
  const originalRef = useRef<TransformEffectConfig>(value);
  const dialRef = useRef<SVGSVGElement>(null);
  const [draggingDial, setDraggingDial] = useState(false);

  useEffect(() => {
    if (open) {
      originalRef.current = { ...value };
      setDraft({ ...value, enabled: true });
      setPreviewOn(true);
    }
  }, [open, value]);

  const updateDraft = (patch: Partial<TransformEffectConfig>) => {
    setDraft((prev) => {
      const next: TransformEffectConfig = { ...prev, ...patch, enabled: true };
      if (previewOn) {
        onLivePreview(next);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!draggingDial) return;

    const handleMove = (e: PointerEvent) => {
      const rect = dialRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const deg = Math.round((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI);
      const snapped = e.shiftKey ? Math.round(deg / 15) * 15 : deg;
      updateDraft({ rotate: snapped });
    };

    const handleUp = () => setDraggingDial(false);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  });

  if (!open) return null;

  const handleTogglePreview = (checked: boolean) => {
    setPreviewOn(checked);
    if (checked) {
      onLivePreview({ ...draft, enabled: true });
    } else {
      onLivePreview(originalRef.current);
    }
  };

  const handleReset = () => {
    const resetVal: TransformEffectConfig = { ...DEFAULT_TRANSFORM_EFFECT, enabled: false };
    setDraft({ ...DEFAULT_TRANSFORM_EFFECT, enabled: true });
    if (previewOn) onLivePreview(resetVal);
  };

  const handleCancel = () => {
    onCancel(originalRef.current);
  };

  const handleOk = () => {
    const isIdentity =
      draft.scaleX === 100 &&
      draft.scaleY === 100 &&
      draft.moveX === 0 &&
      draft.moveY === 0 &&
      draft.rotate === 0 &&
      !draft.reflectX &&
      !draft.reflectY &&
      draft.copies === 0;
    onConfirm({ ...draft, enabled: !isIdentity });
  };

  const dialRad = (draft.rotate * Math.PI) / 180;
  const dialX = 20 + Math.cos(dialRad) * 14;
  const dialY = 20 + Math.sin(dialRad) * 14;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
      <div
        role="dialog"
        aria-label="Transform Effect"
        className="pointer-events-auto w-full max-w-[430px] rounded-xl border border-neutral-300 dark:border-[#323844] bg-white/98 dark:bg-[#1C2027]/98 backdrop-blur-md shadow-2xl overflow-hidden text-neutral-900 dark:text-neutral-100"
      >
        {/* Title Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-200 dark:border-[#2B313D]">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">Transform Effect</h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              Target: {elementName}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#272D38]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Scale Section */}
          <fieldset className="p-3.5 rounded-lg border border-neutral-200 dark:border-[#2C323E] space-y-2.5">
            <legend className="px-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Scale
            </legend>
            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-16 text-xs text-neutral-600 dark:text-neutral-400 text-right">
                    Horizontal
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={draft.scaleX}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updateDraft(draft.linkScale ? { scaleX: v, scaleY: v } : { scaleX: v });
                    }}
                    className="flex-1 studio-slider"
                  />
                  <div className="flex items-center bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643] rounded px-1.5 py-0.5 w-16">
                    <input
                      type="number"
                      min={20}
                      max={200}
                      value={draft.scaleX}
                      onChange={(e) => {
                        const v = Math.max(20, Math.min(200, Number(e.target.value) || 100));
                        updateDraft(draft.linkScale ? { scaleX: v, scaleY: v } : { scaleX: v });
                      }}
                      className="w-full text-right text-xs font-mono-num bg-transparent focus:outline-none"
                    />
                    <span className="text-[10px] text-neutral-400 ml-0.5">%</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="w-16 text-xs text-neutral-600 dark:text-neutral-400 text-right">
                    Vertical
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={draft.scaleY}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updateDraft(draft.linkScale ? { scaleX: v, scaleY: v } : { scaleY: v });
                    }}
                    className="flex-1 studio-slider"
                  />
                  <div className="flex items-center bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643] rounded px-1.5 py-0.5 w-16">
                    <input
                      type="number"
                      min={20}
                      max={200}
                      value={draft.scaleY}
                      onChange={(e) => {
                        const v = Math.max(20, Math.min(200, Number(e.target.value) || 100));
                        updateDraft(draft.linkScale ? { scaleX: v, scaleY: v } : { scaleY: v });
                      }}
                      className="w-full text-right text-xs font-mono-num bg-transparent focus:outline-none"
                    />
                    <span className="text-[10px] text-neutral-400 ml-0.5">%</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => updateDraft({ linkScale: !draft.linkScale })}
                title={draft.linkScale ? 'Unlink Horizontal & Vertical Scale' : 'Link Scale'}
                className={`p-1.5 rounded-md border transition-colors ${
                  draft.linkScale
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-neutral-200 dark:border-[#2F3643] text-neutral-400'
                }`}
              >
                {draft.linkScale ? <Link2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
              </button>
            </div>
          </fieldset>

          {/* Move Section */}
          <fieldset className="p-3.5 rounded-lg border border-neutral-200 dark:border-[#2C323E] space-y-2.5">
            <legend className="px-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Move
            </legend>
            <div className="flex items-center gap-2.5">
              <span className="w-16 text-xs text-neutral-600 dark:text-neutral-400 text-right">
                Horizontal
              </span>
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={draft.moveX}
                onChange={(e) => updateDraft({ moveX: Number(e.target.value) })}
                className="flex-1 studio-slider"
              />
              <div className="flex items-center bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643] rounded px-1.5 py-0.5 w-16">
                <input
                  type="number"
                  min={-120}
                  max={120}
                  value={draft.moveX}
                  onChange={(e) => updateDraft({ moveX: Number(e.target.value) || 0 })}
                  className="w-full text-right text-xs font-mono-num bg-transparent focus:outline-none"
                />
                <span className="text-[10px] text-neutral-400 ml-0.5">px</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="w-16 text-xs text-neutral-600 dark:text-neutral-400 text-right">
                Vertical
              </span>
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={draft.moveY}
                onChange={(e) => updateDraft({ moveY: Number(e.target.value) })}
                className="flex-1 studio-slider"
              />
              <div className="flex items-center bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643] rounded px-1.5 py-0.5 w-16">
                <input
                  type="number"
                  min={-120}
                  max={120}
                  value={draft.moveY}
                  onChange={(e) => updateDraft({ moveY: Number(e.target.value) || 0 })}
                  className="w-full text-right text-xs font-mono-num bg-transparent focus:outline-none"
                />
                <span className="text-[10px] text-neutral-400 ml-0.5">px</span>
              </div>
            </div>
          </fieldset>

          {/* Rotate Section with Interactive Angle Dial */}
          <fieldset className="p-3.5 rounded-lg border border-neutral-200 dark:border-[#2C323E]">
            <legend className="px-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Rotate
            </legend>
            <div className="flex items-center gap-3">
              <span className="w-16 text-xs text-neutral-600 dark:text-neutral-400 text-right">
                Angle
              </span>
              <svg
                ref={dialRef}
                width={40}
                height={40}
                viewBox="0 0 40 40"
                onPointerDown={() => setDraggingDial(true)}
                className="shrink-0 cursor-grab active:cursor-grabbing select-none"
                aria-label="Rotation angle dial"
              >
                <circle
                  cx={20}
                  cy={20}
                  r={17}
                  fill="none"
                  className="stroke-neutral-300 dark:stroke-neutral-600"
                  strokeWidth={1.5}
                />
                <line
                  x1={20}
                  y1={20}
                  x2={dialX}
                  y2={dialY}
                  stroke="var(--accent)"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <circle cx={20} cy={20} r={2.2} fill="var(--accent)" />
              </svg>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={draft.rotate}
                onChange={(e) => updateDraft({ rotate: Number(e.target.value) })}
                className="flex-1 studio-slider"
              />
              <div className="flex items-center bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643] rounded px-1.5 py-0.5 w-16">
                <input
                  type="number"
                  min={-360}
                  max={360}
                  value={draft.rotate}
                  onChange={(e) => updateDraft({ rotate: Number(e.target.value) || 0 })}
                  className="w-full text-right text-xs font-mono-num bg-transparent focus:outline-none"
                />
                <span className="text-[10px] text-neutral-400 ml-0.5">°</span>
              </div>
            </div>
          </fieldset>

          {/* Options, 9-Point Reference Anchor & Copies */}
          <fieldset className="p-3.5 rounded-lg border border-neutral-200 dark:border-[#2C323E] space-y-3">
            <legend className="px-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Options
            </legend>

            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.scaleStrokes}
                  onChange={(e) => updateDraft({ scaleStrokes: e.target.checked })}
                  className="accent-[var(--accent)] rounded"
                />
                <span>Scale Strokes & Effects</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.reflectX}
                  onChange={(e) => updateDraft({ reflectX: e.target.checked })}
                  className="accent-[var(--accent)] rounded"
                />
                <span>Reflect X</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.random}
                  onChange={(e) => updateDraft({ random: e.target.checked })}
                  className="accent-[var(--accent)] rounded"
                />
                <span>Random</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.reflectY}
                  onChange={(e) => updateDraft({ reflectY: e.target.checked })}
                  className="accent-[var(--accent)] rounded"
                />
                <span>Reflect Y</span>
              </label>
            </div>

            <div className="pt-2 border-t border-neutral-200/80 dark:border-[#282E3A] flex items-center justify-between gap-4">
              {/* 9-Point Reference Anchor Matrix */}
              <div className="flex items-center gap-2.5">
                <div
                  className="grid grid-cols-3 gap-1 p-1.5 rounded-md bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643]"
                  aria-label="Reference point anchor"
                >
                  {ANCHOR_POINTS.map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => updateDraft({ anchor: pt })}
                      title={`Anchor: ${pt.toUpperCase()}`}
                      className={`w-2.5 h-2.5 rounded-[2px] transition-colors ${
                        draft.anchor === pt
                          ? 'bg-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'bg-neutral-300 dark:bg-neutral-600 hover:bg-neutral-400'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-neutral-500">Origin</span>
              </div>

              {/* Copies Control */}
              <div className="flex items-center gap-2 flex-1 justify-end">
                <span className="text-xs text-neutral-600 dark:text-neutral-400">Copies</span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={draft.copies}
                  onChange={(e) => updateDraft({ copies: Number(e.target.value) })}
                  className="w-24 studio-slider"
                />
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={draft.copies}
                  onChange={(e) =>
                    updateDraft({
                      copies: Math.max(0, Math.min(24, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-12 text-right text-xs font-mono-num bg-neutral-100 dark:bg-[#14171D] border border-neutral-200 dark:border-[#2F3643] rounded px-1.5 py-1 focus:outline-none"
                />
              </div>
            </div>
          </fieldset>

          {/* Footer: Preview Checkbox + Reset + Cancel + OK */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewOn}
                  onChange={(e) => handleTogglePreview(e.target.checked)}
                  className="accent-[var(--accent)] rounded"
                />
                <span>Preview</span>
              </label>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2F3643] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#252B36] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleOk}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
