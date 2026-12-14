import React from 'react';
import { Moon, RotateCcw, Sun, X } from 'lucide-react';
import type {
  AppearanceSettings,
  DensityMode,
  GridPattern,
  LayoutMode,
} from '../types/studio';
import { ACCENT_SWATCHES, DEFAULT_APPEARANCE } from '../lib/storage';

interface AppearanceDrawerProps {
  open: boolean;
  settings: AppearanceSettings;
  onChange: (patch: Partial<AppearanceSettings>) => void;
  onClose: () => void;
}

export const AppearanceDrawer: React.FC<AppearanceDrawerProps> = ({
  open,
  settings,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label="Appearance and Layout"
        className="relative z-10 w-full max-w-sm h-full bg-white dark:bg-[#13161B] border-l border-neutral-200 dark:border-[#252A33] shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-[#252A33]">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Appearance & Layout
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Customize theme, accent color, and panel arrangement.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1E232B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Color Theme
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange({ theme: 'light' })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors ${
                  settings.theme === 'light'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                }`}
              >
                <Sun className="w-4 h-4" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onChange({ theme: 'dark' })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors ${
                  settings.theme === 'dark'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                }`}
              >
                <Moon className="w-4 h-4" />
                Dark
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Accent Color
              </h3>
              <span className="font-mono-num text-[11px] text-neutral-500 uppercase">
                {settings.accentColor}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {ACCENT_SWATCHES.map((sw) => {
                const active = settings.accentColor.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => onChange({ accentColor: sw.hex })}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-neutral-200 dark:border-[#252A33] hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <span className="text-[11px] font-medium text-neutral-800 dark:text-neutral-200 truncate">
                      {sw.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-200 dark:border-[#252A33] bg-neutral-50 dark:bg-[#1A1E25] cursor-pointer">
              <span className="text-xs text-neutral-700 dark:text-neutral-300">
                Custom accent hex
              </span>
              <input
                type="color"
                value={settings.accentColor}
                onChange={(e) => onChange({ accentColor: e.target.value })}
                className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
            <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Editor Panel Layout
            </h3>
            <div className="space-y-2">
              {(
                [
                  {
                    id: 'standard',
                    label: 'Standard (Left & Right)',
                    desc: 'Shapes library on the left, Inspector on the right.',
                  },
                  {
                    id: 'swapped',
                    label: 'Swapped Sides',
                    desc: 'Inspector on the left, Shapes library on the right.',
                  },
                  {
                    id: 'focus',
                    label: 'Canvas Focus',
                    desc: 'Hide sidebars for maximum artboard workspace.',
                  },
                ] as { id: LayoutMode; label: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ layout: opt.id })}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    settings.layout === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-neutral-200 dark:border-[#252A33] hover:bg-neutral-50 dark:hover:bg-[#1A1E25]'
                  }`}
                >
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                    {opt.label}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-neutral-200 dark:border-[#252A33]">
            <div>
              <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
                Canvas Backdrop Pattern
              </h3>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'dots', label: 'Dots' },
                    { id: 'grid', label: 'Grid' },
                    { id: 'plain', label: 'Plain' },
                  ] as { id: GridPattern; label: string }[]
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onChange({ gridPattern: g.id })}
                    className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      settings.gridPattern === g.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
                Interface Density
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'comfortable', label: 'Comfortable' },
                    { id: 'compact', label: 'Compact' },
                  ] as { id: DensityMode; label: string }[]
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onChange({ density: d.id })}
                    className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      settings.density === d.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-neutral-200 dark:border-[#252A33] text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-neutral-200 dark:border-[#252A33]">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_APPEARANCE)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1E25] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Defaults
          </button>
        </div>
      </div>
    </div>
  );
};
