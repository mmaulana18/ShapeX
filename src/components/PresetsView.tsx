import React, { useRef, useState } from 'react';
import { BookmarkPlus, Check, Download, Trash2, Upload } from 'lucide-react';
import type { StudioPreset } from '../types/studio';
import { ShapeThumbnail } from './ShapeThumbnail';

interface PresetsViewProps {
  builtInPresets: StudioPreset[];
  userPresets: StudioPreset[];
  onSaveCurrentPreset: (name: string, description: string) => void;
  onApplyPreset: (preset: StudioPreset) => void;
  onDeletePreset: (id: string) => void;
  onImportPresetsJson: (presets: StudioPreset[]) => void;
}

export const PresetsView: React.FC<PresetsViewProps> = ({
  builtInPresets,
  userPresets,
  onSaveCurrentPreset,
  onApplyPreset,
  onDeletePreset,
  onImportPresetsJson,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSaveCurrentPreset(
      trimmed,
      description.trim() || 'Saved geometric breeding parameters and studio style.'
    );
    setName('');
    setDescription('');
  };

  const handleApply = (preset: StudioPreset) => {
    onApplyPreset(preset);
    setAppliedId(preset.id);
    setTimeout(() => setAppliedId(null), 1600);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(userPresets, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bentuklab-presets-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        setImportError('Invalid JSON preset file format.');
        return;
      }
      onImportPresetsJson(parsed as StudioPreset[]);
    } catch {
      setImportError('Failed to parse JSON preset file.');
    } finally {
      e.target.value = '';
    }
  };

  const renderPresetCard = (preset: StudioPreset) => {
    const isJustApplied = appliedId === preset.id;
    return (
      <div
        key={preset.id}
        className="flex flex-col justify-between p-4 rounded-xl border border-neutral-200 dark:border-[#252A33] bg-white dark:bg-[#13161B] hover:border-neutral-300 dark:hover:border-[#343B47] transition-colors"
      >
        <div>
          <div className="flex items-start gap-3.5">
            <div className="w-14 h-14 rounded-lg border border-neutral-200 dark:border-[#252A33] bg-neutral-50 dark:bg-[#1A1E25] flex items-center justify-center shrink-0">
              <ShapeThumbnail
                shape={preset.sampleShape}
                size={44}
                style={preset.style}
                gridMap={preset.gridMap}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                {preset.name}
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 font-mono-num">
                {preset.breeding.mode} · {preset.artboardSize}×{preset.artboardSize}px ·{' '}
                {preset.style.fillType}
                {preset.gridMap?.enabled ? ` · ${preset.gridMap.type}` : ''}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2 line-clamp-2 leading-relaxed">
                {preset.description}
              </p>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-1.5">
            {preset.palette.map((hex, i) => (
              <span
                key={`${preset.id}-c-${i}`}
                className="w-4 h-4 rounded-sm border border-neutral-300/70 dark:border-neutral-700"
                style={{ backgroundColor: hex }}
                title={hex}
              />
            ))}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-[#20252E] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleApply(preset)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              isJustApplied
                ? 'bg-emerald-600 text-white'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
            }`}
          >
            {isJustApplied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Applied
              </>
            ) : (
              <span>Apply Preset</span>
            )}
          </button>

          {!preset.isBuiltIn && (
            <button
              type="button"
              onClick={() => onDeletePreset(preset.id)}
              title="Delete preset"
              className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-neutral-50 dark:bg-[#0D0F12]">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-[#252A33] bg-white dark:bg-[#13161B]">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div>
              <h1 className="text-base font-semibold text-neutral-900 dark:text-white">
                Save Studio Presets
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Capture your active breeding parameters, grid map, color palette, stroke style, and artboard dimensions for instant reuse.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <button
                type="button"
                disabled={userPresets.length === 0}
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25] disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </div>
          </div>

          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <label className="md:col-span-4 block">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Preset Name
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Fintech Icons 120px"
                className="mt-1 w-full px-3 py-2 text-xs bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="md:col-span-5 block">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Short Description
              </span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Soft corners, isometric grid, cobalt palette..."
                className="mt-1 w-full px-3 py-2 text-xs bg-neutral-50 dark:bg-[#1A1E25] border border-neutral-200 dark:border-[#2A303B] rounded-lg text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
            <div className="md:col-span-3">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors whitespace-nowrap"
              >
                <BookmarkPlus className="w-4 h-4" />
                Save Active Setup
              </button>
            </div>
          </form>

          {importError && (
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">{importError}</p>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Your Saved Presets
            </h2>
            <span className="text-xs text-neutral-500 font-mono-num">
              {userPresets.length} {userPresets.length === 1 ? 'preset' : 'presets'}
            </span>
          </div>

          {userPresets.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-[#2A303B] bg-white/50 dark:bg-[#13161B]/50">
              <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                No custom presets saved yet
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                Configure your shape breeding setup in the Canvas Editor, then save it above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {userPresets.map(renderPresetCard)}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Built-In Studio Presets
            </h2>
            <span className="text-xs text-neutral-500">One-click apply to canvas</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {builtInPresets.map(renderPresetCard)}
          </div>
        </section>
      </div>
    </div>
  );
};
