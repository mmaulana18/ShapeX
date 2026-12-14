import React, { useState } from 'react';
import { ArrowLeftRight, ArrowRight, Plus, Repeat, Shuffle } from 'lucide-react';
import type { ElementStyle, GridMapConfig, ShapeDNA } from '../types/studio';
import { ShapeThumbnail } from './ShapeThumbnail';

interface BreedingDockProps {
  parentA: ShapeDNA;
  parentB: ShapeDNA;
  hybridResult: ShapeDNA;
  activeStyle: ElementStyle;
  gridMap: GridMapConfig;
  onDropToSlot: (slot: 'A' | 'B', shape: ShapeDNA) => void;
  onSwapParents: () => void;
  onPromoteHybridToParentA: () => void;
  onAddHybridToCanvas: () => void;
  onRandomizePair: () => void;
}

export const BreedingDock: React.FC<BreedingDockProps> = ({
  parentA,
  parentB,
  hybridResult,
  activeStyle,
  gridMap,
  onDropToSlot,
  onSwapParents,
  onPromoteHybridToParentA,
  onAddHybridToCanvas,
  onRandomizePair,
}) => {
  const [hoverSlot, setHoverSlot] = useState<'A' | 'B' | null>(null);

  const handleDragOver = (e: React.DragEvent, slot: 'A' | 'B') => {
    if (!e.dataTransfer.types.includes('application/x-bentuklab-shape')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setHoverSlot(slot);
  };

  const handleDrop = (e: React.DragEvent, slot: 'A' | 'B') => {
    e.preventDefault();
    setHoverSlot(null);
    const raw = e.dataTransfer.getData('application/x-bentuklab-shape');
    if (!raw) return;
    try {
      const shape = JSON.parse(raw) as ShapeDNA;
      onDropToSlot(slot, shape);
    } catch {
      // Ignore malformed drop
    }
  };

  const handleDragHybrid = (e: React.DragEvent) => {
    e.dataTransfer.setData('application/x-bentuklab-shape', JSON.stringify(hybridResult));
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <div className="bg-white dark:bg-[#13161B] border-t border-neutral-200 dark:border-[#252A33] px-4 py-3 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Visual Equation: Parent A x Parent B = Offspring */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            onDragOver={(e) => handleDragOver(e, 'A')}
            onDragLeave={() => setHoverSlot(null)}
            onDrop={(e) => handleDrop(e, 'A')}
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
              hoverSlot === 'A'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-neutral-200 dark:border-[#252A33] bg-neutral-50 dark:bg-[#181C22]'
            }`}
          >
            <ShapeThumbnail
              shape={parentA}
              size={30}
              useCurrentColor
              className="text-neutral-800 dark:text-neutral-200 shrink-0"
            />
            <div className="min-w-0 max-w-[104px]">
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-tight">
                Parent A · G{parentA.generation}
              </p>
              <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                {parentA.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwapParents}
            title="Swap Parent A and Parent B"
            className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1F242D] transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <div
            onDragOver={(e) => handleDragOver(e, 'B')}
            onDragLeave={() => setHoverSlot(null)}
            onDrop={(e) => handleDrop(e, 'B')}
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
              hoverSlot === 'B'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-neutral-200 dark:border-[#252A33] bg-neutral-50 dark:bg-[#181C22]'
            }`}
          >
            <ShapeThumbnail
              shape={parentB}
              size={30}
              useCurrentColor
              className="text-neutral-800 dark:text-neutral-200 shrink-0"
            />
            <div className="min-w-0 max-w-[104px]">
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-tight">
                Parent B · G{parentB.generation}
              </p>
              <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                {parentB.name}
              </p>
            </div>
          </div>

          <ArrowRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />

          <div
            draggable
            onDragStart={handleDragHybrid}
            title="Drag this bred result directly onto the canvas"
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] cursor-grab active:cursor-grabbing"
          >
            <ShapeThumbnail
              shape={hybridResult}
              size={32}
              style={activeStyle}
              gridMap={gridMap}
              className="shrink-0"
            />
            <div className="min-w-0 max-w-[140px]">
              <p className="text-[10px] font-medium text-[var(--accent)] leading-tight">
                Result · Gen {hybridResult.generation}
              </p>
              <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                {hybridResult.name}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRandomizePair}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1E232B] transition-colors whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Randomize</span>
          </button>

          <button
            type="button"
            onClick={onPromoteHybridToParentA}
            title="Promote this result to Parent A for continuous multi-generation breeding"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-900 dark:text-neutral-100 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Breed Again</span>
          </button>

          <button
            type="button"
            onClick={onAddHybridToCanvas}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Layer</span>
          </button>
        </div>
      </div>
    </div>
  );
};
