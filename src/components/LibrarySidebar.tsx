import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { CanvasElement, ShapeDNA, UploadedAsset } from '../types/studio';
import { PRIMITIVE_CATALOG } from '../lib/geometryEngine';
import { ShapeThumbnail } from './ShapeThumbnail';

interface LibrarySidebarProps {
  primitives: ShapeDNA[];
  lineageHistory: ShapeDNA[];
  uploadedAssets: UploadedAsset[];
  elements: CanvasElement[];
  selectedElementId: string | null;
  parentAId: string;
  parentBId: string;
  compact: boolean;
  onAddShapeToCanvas: (shape: ShapeDNA) => void;
  onAssignParent: (slot: 'A' | 'B', shape: ShapeDNA) => void;
  onUploadFile: (file: File) => Promise<void>;
  onAddImageMaskedElement: (asset: UploadedAsset) => void;
  onSelectElement: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onReorderElement: (id: string, dir: 'up' | 'down') => void;
  uploadNotice: string | null;
  onDismissUploadNotice: () => void;
}

type SidebarSection = 'library' | 'lineage' | 'layers';

export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
  primitives,
  lineageHistory,
  uploadedAssets,
  elements,
  selectedElementId,
  parentAId,
  parentBId,
  compact,
  onAddShapeToCanvas,
  onAssignParent,
  onUploadFile,
  onAddImageMaskedElement,
  onSelectElement,
  onToggleVisibility,
  onToggleLock,
  onDuplicateElement,
  onDeleteElement,
  onReorderElement,
  uploadNotice,
  onDismissUploadNotice,
}) => {
  const [section, setSection] = useState<SidebarSection>('library');
  const [query, setQuery] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredPrimitives = primitives.filter((s) =>
    s.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleDragStartShape = (e: React.DragEvent, shape: ShapeDNA) => {
    e.dataTransfer.setData('application/x-bentuklab-shape', JSON.stringify(shape));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      await onUploadFile(file);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const pad = compact ? 'p-3' : 'p-4';

  return (
    <aside className="flex flex-col h-full w-full bg-white dark:bg-[#13161B] border-neutral-200 dark:border-[#252A33] select-none overflow-hidden">
      {/* Segmented Navigation */}
      <div className={`${pad} pb-3 border-b border-neutral-200 dark:border-[#252A33]`}>
        <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#1A1E25] rounded-lg">
          {(
            [
              { id: 'library', label: 'Shapes' },
              { id: 'lineage', label: `Lineage (${lineageHistory.length})` },
              { id: 'layers', label: `Layers (${elements.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                section === tab.id
                  ? 'bg-white dark:bg-[#252A33] text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Section Content */}
      <div className="flex-1 overflow-y-auto">
        {section === 'library' && (
          <div className={`${pad} space-y-5`}>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search geometric shapes..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Primitives ({filteredPrimitives.length})
                </h2>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Drag to canvas
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {filteredPrimitives.map((shape) => {
                  const isA = shape.id === parentAId;
                  const isB = shape.id === parentBId;
                  const meta = PRIMITIVE_CATALOG.find((m) => m.type === shape.primitiveType);
                  return (
                    <div
                      key={shape.id}
                      draggable
                      onDragStart={(e) => handleDragStartShape(e, shape)}
                      className={`group relative flex flex-col items-center p-2.5 rounded-lg border transition-colors cursor-grab active:cursor-grabbing ${
                        isA || isB
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-neutral-200 dark:border-[#252A33] bg-neutral-50/70 dark:bg-[#181C22] hover:border-neutral-300 dark:hover:border-[#363D4A]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onAddShapeToCanvas(shape)}
                        title={`Add ${shape.name} to canvas`}
                        className="flex flex-col items-center w-full focus:outline-none"
                      >
                        <ShapeThumbnail
                          shape={shape}
                          size={40}
                          useCurrentColor
                          className="text-neutral-800 dark:text-neutral-200 group-hover:text-[var(--accent)] transition-colors"
                        />
                        <span className="mt-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 truncate max-w-full">
                          {shape.name}
                        </span>
                        <span className="text-[10px] text-neutral-400 dark:text-neutral-500 capitalize">
                          {meta?.category ?? 'geometry'}
                        </span>
                      </button>

                      <div className="mt-2 flex items-center gap-1 w-full">
                        <button
                          type="button"
                          onClick={() => onAssignParent('A', shape)}
                          className={`flex-1 py-1 text-[10px] font-semibold rounded transition-colors ${
                            isA
                              ? 'bg-[var(--accent)] text-white'
                              : 'bg-neutral-200/70 dark:bg-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300/80 dark:hover:bg-[#313844]'
                          }`}
                        >
                          Parent A
                        </button>
                        <button
                          type="button"
                          onClick={() => onAssignParent('B', shape)}
                          className={`flex-1 py-1 text-[10px] font-semibold rounded transition-colors ${
                            isB
                              ? 'bg-[var(--accent)] text-white'
                              : 'bg-neutral-200/70 dark:bg-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300/80 dark:hover:bg-[#313844]'
                          }`}
                        >
                          Parent B
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom Image Upload */}
            <div className="pt-4 border-t border-neutral-200 dark:border-[#252A33]">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Custom Assets
                </h2>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  PNG · JPG · SVG
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border border-dashed border-neutral-300 dark:border-[#343B47] text-neutral-700 dark:text-neutral-300 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {isUploading ? 'Tracing silhouette...' : 'Upload Image / SVG'}
                </span>
              </button>

              {uploadNotice && (
                <div className="mt-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200 flex items-start justify-between gap-2">
                  <span>{uploadNotice}</span>
                  <button
                    type="button"
                    onClick={onDismissUploadNotice}
                    className="text-amber-600 dark:text-amber-300 hover:underline shrink-0 font-medium"
                  >
                    Close
                  </button>
                </div>
              )}

              {uploadedAssets.length > 0 && (
                <div className="mt-3 space-y-2">
                  {uploadedAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => handleDragStartShape(e, asset.tracedShape)}
                      className="p-2 rounded-lg border border-neutral-200 dark:border-[#252A33] bg-neutral-50 dark:bg-[#181C22] space-y-2 cursor-grab"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={asset.previewUrl}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded object-cover border border-neutral-200 dark:border-[#2A303B] shrink-0 bg-white"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                            {asset.name}
                          </p>
                          <p className="text-[10px] text-neutral-500 font-mono-num">
                            {asset.workingWidth}×{asset.workingHeight}px
                            {asset.wasDownscaled ? ` (from ${asset.originalWidth}px)` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => onAssignParent('A', asset.tracedShape)}
                          className="py-1 text-[10px] font-medium rounded bg-neutral-200/70 dark:bg-[#252A33] text-neutral-700 dark:text-neutral-200 hover:bg-[var(--accent)] hover:text-white transition-colors"
                        >
                          Parent A
                        </button>
                        <button
                          type="button"
                          onClick={() => onAssignParent('B', asset.tracedShape)}
                          className="py-1 text-[10px] font-medium rounded bg-neutral-200/70 dark:bg-[#252A33] text-neutral-700 dark:text-neutral-200 hover:bg-[var(--accent)] hover:text-white transition-colors"
                        >
                          Parent B
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddImageMaskedElement(asset)}
                          className="py-1 text-[10px] font-medium rounded bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors"
                        >
                          To Canvas
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'lineage' && (
          <div className={`${pad} space-y-3`}>
            <div>
              <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Breeding Lineage
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Drag any bred hybrid onto the canvas or assign as Parent A/B to breed next generations.
              </p>
            </div>

            {lineageHistory.length === 0 ? (
              <div className="py-8 px-4 text-center border border-dashed border-neutral-200 dark:border-[#252A33] rounded-lg">
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  No bred shapes yet
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Use the Breeding Dock below the canvas or drop one shape onto another.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {lineageHistory.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => handleDragStartShape(e, item)}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-[#252A33] bg-neutral-50/70 dark:bg-[#181C22] hover:border-[var(--accent)] transition-colors cursor-grab"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-md bg-white dark:bg-[#13161B] border border-neutral-200 dark:border-[#252A33] flex items-center justify-center shrink-0">
                        <ShapeThumbnail shape={item} size={32} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-num">
                          Generation {item.generation}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddShapeToCanvas(item)}
                        title="Add to canvas"
                        className="p-1.5 rounded-md text-neutral-500 hover:text-[var(--accent)] hover:bg-neutral-200/60 dark:hover:bg-[#252A33]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAssignParent('A', item)}
                        className="flex-1 py-1 text-[10px] font-semibold rounded bg-neutral-200/70 dark:bg-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-[var(--accent)] hover:text-white transition-colors"
                      >
                        Set Parent A
                      </button>
                      <button
                        type="button"
                        onClick={() => onAssignParent('B', item)}
                        className="flex-1 py-1 text-[10px] font-semibold rounded bg-neutral-200/70 dark:bg-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-[var(--accent)] hover:text-white transition-colors"
                      >
                        Set Parent B
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'layers' && (
          <div className={`${pad} space-y-2.5`}>
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Canvas Layers
              </h2>
              <span className="text-[11px] text-neutral-500 font-mono-num">
                {elements.length} {elements.length === 1 ? 'object' : 'objects'}
              </span>
            </div>

            {elements.length === 0 ? (
              <div className="py-8 px-4 text-center border border-dashed border-neutral-200 dark:border-[#252A33] rounded-lg">
                <p className="text-xs text-neutral-500">
                  Canvas is empty. Drag or click any primitive from the Shapes tab.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {[...elements].reverse().map((el, revIdx) => {
                  const isSelected = el.id === selectedElementId;
                  return (
                    <div
                      key={el.id}
                      onClick={() => onSelectElement(el.id)}
                      className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-neutral-200 dark:border-[#252A33] bg-neutral-50/70 dark:bg-[#181C22] hover:border-neutral-300 dark:hover:border-[#343B47]'
                      }`}
                    >
                      <ShapeThumbnail
                        shape={el.shape}
                        size={24}
                        style={el.style}
                        className="shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {el.name}
                        </p>
                        <p className="text-[10px] text-neutral-500 font-mono-num">
                          G{el.shape.generation} · {Math.round(el.scale * 100)}%
                          {el.overlapMode !== 'normal' ? ` · ${el.overlapMode}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={revIdx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderElement(el.id, 'up');
                          }}
                          title="Bring forward"
                          className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={revIdx === elements.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderElement(el.id, 'down');
                          }}
                          title="Send backward"
                          className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleVisibility(el.id);
                          }}
                          title={el.visible ? 'Hide' : 'Show'}
                          className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                        >
                          {el.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLock(el.id);
                          }}
                          title={el.locked ? 'Unlock' : 'Lock'}
                          className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                        >
                          {el.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateElement(el.id);
                          }}
                          title="Duplicate"
                          className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteElement(el.id);
                          }}
                          title="Delete"
                          className="p-1 text-neutral-500 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
