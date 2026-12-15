import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PanelLeft, SlidersHorizontal } from 'lucide-react';
import type {
  ActiveTab,
  AppearanceSettings,
  BatchConfig,
  BatchItem,
  BreedingParams,
  CanvasElement,
  ElementStyle,
  GridMapConfig,
  ShapeDNA,
  ShapeModifiers,
  StudioPreset,
  UploadedAsset,
} from './types/studio';
import {
  applyModifiersToShape,
  BREED_MODES,
  breedShapes,
  createPrimitiveShape,
  getAllPrimitiveShapes,
  processUploadedAsset,
} from './lib/geometryEngine';
import { DEFAULT_MULTI_PALETTE } from './lib/mathCompositionEngine';
import {
  DEFAULT_EXTRUDE_3D,
  DEFAULT_GRID_MAP,
  DEFAULT_TRANSFORM_EFFECT,
} from './lib/gridAnd3DEngine';
import { DEFAULT_ARTBOARD_SIZE } from './lib/performanceGuard';
import {
  createBuiltInPresets,
  darkenHex,
  hexToRgba,
  loadAppearanceSettings,
  loadUserPresets,
  saveAppearanceSettings,
  saveUserPresets,
} from './lib/storage';
import { LibrarySidebar } from './components/LibrarySidebar';
import { CanvasStage } from './components/CanvasStage';
import { BreedingDock } from './components/BreedingDock';
import { InspectorPanel } from './components/InspectorPanel';
import { BatchSetView } from './components/BatchSetView';
import { PresetsView } from './components/PresetsView';
import { AppearanceDrawer } from './components/AppearanceDrawer';
import { ExportModal } from './components/ExportModal';
import { TransformEffectModal } from './components/TransformEffectModal';

const INITIAL_BREEDING: BreedingParams = {
  mode: 'bauhaus',
  ratio: 48,
  rotationB: 30,
  smoothing: 45,
  symmetryFolds: 0,
  innerScale: 46,
  mathOrder: 6,
  mathVariant: 0,
};

const INITIAL_STYLE: ElementStyle = {
  fillType: 'solid',
  fillColor: '#1D5BD6',
  gradientColor2: '#F4C414',
  gradientAngle: 135,
  strokeColor: '#0F172A',
  strokeWidth: 0,
  opacity: 1,
  multiColor: true,
  palette: [...DEFAULT_MULTI_PALETTE],
  maxColors: 5,
};

export default function App() {
  const primitives = useMemo(() => getAllPrimitiveShapes(), []);
  const builtInPresets = useMemo(() => createBuiltInPresets(), []);

  // Navigation & Overlays
  const [activeTab, setActiveTab] = useState<ActiveTab>('canvas');
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [transformModalOpen, setTransformModalOpen] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'library' | 'inspector'>('none');

  // Appearance (Theme, Accent, Layout, Grid, Density)
  const [appearance, setAppearance] = useState<AppearanceSettings>(() =>
    loadAppearanceSettings()
  );

  // Breeding Parents, Live Parameters & Grid Map
  const [parentA, setParentA] = useState<ShapeDNA>(() => createPrimitiveShape('circle'));
  const [parentB, setParentB] = useState<ShapeDNA>(() => createPrimitiveShape('triangle'));
  const [breeding, setBreeding] = useState<BreedingParams>(INITIAL_BREEDING);
  const [gridMap, setGridMap] = useState<GridMapConfig>(DEFAULT_GRID_MAP);

  const liveHybrid = useMemo(
    () => breedShapes(parentA, parentB, breeding, `live-${parentA.id}-${parentB.id}`),
    [parentA, parentB, breeding]
  );

  // Lineage History
  const [lineageHistory, setLineageHistory] = useState<ShapeDNA[]>(() => [
    breedShapes(
      createPrimitiveShape('circle'),
      createPrimitiveShape('triangle'),
      INITIAL_BREEDING,
      'hybrid-initial-1'
    ),
  ]);

  // Uploaded Custom Assets
  const [uploadedAssets, setUploadedAssets] = useState<UploadedAsset[]>([]);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  // Artboard & Canvas Elements
  const [artboardSize, setArtboardSize] = useState<number>(DEFAULT_ARTBOARD_SIZE);
  const [artboardBg, setArtboardBg] = useState<string>('transparent');
  const [defaultStyle, setDefaultStyle] = useState<ElementStyle>(INITIAL_STYLE);

  const [elements, setElements] = useState<CanvasElement[]>(() => {
    const initialShape = breedShapes(
      createPrimitiveShape('circle'),
      createPrimitiveShape('triangle'),
      INITIAL_BREEDING,
      'hybrid-initial-canvas'
    );
    return [
      {
        id: 'el-initial-1',
        name: initialShape.name,
        shape: initialShape,
        x: DEFAULT_ARTBOARD_SIZE / 2,
        y: DEFAULT_ARTBOARD_SIZE / 2,
        scale: 0.92,
        rotation: 0,
        visible: true,
        locked: false,
        style: INITIAL_STYLE,
        overlapMode: 'normal',
        extrude3D: { ...DEFAULT_EXTRUDE_3D },
        transformEffect: { ...DEFAULT_TRANSFORM_EFFECT },
      },
    ];
  });

  const [selectedElementId, setSelectedElementId] = useState<string | null>('el-initial-1');

  // Undo / Redo Stack
  const [undoStack, setUndoStack] = useState<CanvasElement[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasElement[][]>([]);

  // Batch Set Config
  const [batchConfig, setBatchConfig] = useState<BatchConfig>({
    count: 30,
    artboardSize: DEFAULT_ARTBOARD_SIZE,
    formats: ['svg', 'png'],
    backgroundColor: 'transparent',
    palette: [...DEFAULT_MULTI_PALETTE],
    variationIntensity: 68,
    seed: 1042,
    packName: 'shapex-elements',
    algorithmScope: 'element-sheet',
    maxColors: 5,
  });

  // Saved User Presets
  const [userPresets, setUserPresets] = useState<StudioPreset[]>(() => loadUserPresets());

  // Sync Dark Class & Accent CSS Variables
  useEffect(() => {
    const root = document.documentElement;
    if (appearance.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--accent', appearance.accentColor);
    root.style.setProperty('--accent-hover', darkenHex(appearance.accentColor, 0.14));
    root.style.setProperty('--accent-soft', hexToRgba(appearance.accentColor, 0.13));
    saveAppearanceSettings(appearance);
  }, [appearance]);

  const updateAppearance = useCallback((patch: Partial<AppearanceSettings>) => {
    setAppearance((prev) => ({ ...prev, ...patch }));
  }, []);

  const commitElements = useCallback(
    (updater: (prev: CanvasElement[]) => CanvasElement[]) => {
      setElements((prev) => {
        const next = updater(prev);
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setElements((curr) => {
        setRedoStack((r) => [...r, curr]);
        return previous;
      });
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setElements((curr) => {
        setUndoStack((u) => [...u, curr]);
        return next;
      });
      return prev.slice(0, -1);
    });
  }, []);

  const recordLineage = useCallback((shape: ShapeDNA) => {
    if (shape.generation < 1) return;
    setLineageHistory((prev) => {
      if (prev.some((s) => s.id === shape.id)) return prev;
      return [shape, ...prev].slice(0, 32);
    });
  }, []);

  const selectedElement = useMemo(
    () => elements.find((el) => el.id === selectedElementId) ?? null,
    [elements, selectedElementId]
  );

  // Helper: sync a freshly computed hybrid directly onto the selected canvas element automatically
  const syncLiveHybridToSelected = useCallback(
    (nextParentA: ShapeDNA, nextParentB: ShapeDNA, nextBreeding: BreedingParams) => {
      const nextShape = breedShapes(
        nextParentA,
        nextParentB,
        nextBreeding,
        `hybrid-auto-${nextParentA.id}-${nextParentB.id}`
      );
      setElements((prev) => {
        if (prev.length === 0) return prev;
        const targetId = selectedElementId ?? prev[prev.length - 1].id;
        return prev.map((el) =>
          el.id === targetId
            ? {
                ...el,
                name: nextShape.name,
                shape: {
                  ...nextShape,
                  // Preserve custom fraction/aspect modifiers already applied to this canvas element
                  modifiers: el.shape.modifiers ?? nextShape.modifiers,
                },
              }
            : el
        );
      });
    },
    [selectedElementId]
  );

  // Automatic real-time breeding parameter handler (NO manual Apply click needed!)
  const handleChangeBreeding = useCallback(
    (patch: Partial<BreedingParams>) => {
      setBreeding((prev) => {
        const next = { ...prev, ...patch };
        syncLiveHybridToSelected(parentA, parentB, next);
        return next;
      });
    },
    [parentA, parentB, syncLiveHybridToSelected]
  );

  // Keyboard shortcuts on Canvas tab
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

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (activeTab !== 'canvas' || !selectedElementId) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        commitElements((prev) => prev.filter((el) => el.id !== selectedElementId));
        setSelectedElementId(null);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const found = elements.find((el) => el.id === selectedElementId);
        if (found) {
          const copy: CanvasElement = {
            ...found,
            id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            name: `${found.name} Copy`,
            x: Math.min(artboardSize, found.x + artboardSize * 0.06),
            y: Math.min(artboardSize, found.y + artboardSize * 0.06),
          };
          commitElements((prev) => [...prev, copy]);
          setSelectedElementId(copy.id);
        }
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        commitElements((prev) =>
          prev.map((el) =>
            el.id === selectedElementId && !el.locked
              ? { ...el, x: Number((el.x + dx).toFixed(1)), y: Number((el.y + dy).toFixed(1)) }
              : el
          )
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, selectedElementId, elements, artboardSize, commitElements, handleUndo, handleRedo]);

  // Handlers
  const handleAddShapeToCanvas = useCallback(
    (shape: ShapeDNA, x?: number, y?: number) => {
      const id = `el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newEl: CanvasElement = {
        id,
        name: shape.name,
        shape,
        x: x ?? artboardSize / 2,
        y: y ?? artboardSize / 2,
        scale: 0.85,
        rotation: 0,
        visible: true,
        locked: false,
        style: { ...defaultStyle },
        overlapMode: 'normal',
        extrude3D: { ...DEFAULT_EXTRUDE_3D },
        transformEffect: { ...DEFAULT_TRANSFORM_EFFECT },
      };
      commitElements((prev) => [...prev, newEl]);
      setSelectedElementId(id);
      recordLineage(shape);
      setMobileDrawer('none');
    },
    [artboardSize, defaultStyle, commitElements, recordLineage]
  );

  const handleDropBreedOnElement = useCallback(
    (targetElementId: string, droppedShape: ShapeDNA) => {
      const target = elements.find((el) => el.id === targetElementId);
      if (!target) return;

      const offspring = breedShapes(target.shape, droppedShape, breeding);
      setParentA(target.shape);
      setParentB(droppedShape);
      recordLineage(offspring);

      commitElements((prev) =>
        prev.map((el) =>
          el.id === targetElementId
            ? {
                ...el,
                name: offspring.name,
                shape: offspring,
              }
            : el
        )
      );
      setSelectedElementId(targetElementId);
    },
    [elements, breeding, recordLineage, commitElements]
  );

  const handleAssignParent = useCallback(
    (slot: 'A' | 'B', shape: ShapeDNA) => {
      const nextA = slot === 'A' ? shape : parentA;
      const nextB = slot === 'B' ? shape : parentB;
      if (slot === 'A') setParentA(shape);
      else setParentB(shape);
      syncLiveHybridToSelected(nextA, nextB, breeding);
    },
    [parentA, parentB, breeding, syncLiveHybridToSelected]
  );

  const handleSwapParents = useCallback(() => {
    setParentA(parentB);
    setParentB(parentA);
    syncLiveHybridToSelected(parentB, parentA, breeding);
  }, [parentA, parentB, breeding, syncLiveHybridToSelected]);

  const handlePromoteHybridToParentA = useCallback(() => {
    const frozen: ShapeDNA = {
      ...liveHybrid,
      id: `hybrid-g${liveHybrid.generation}-${Date.now()}`,
    };
    recordLineage(frozen);
    const nextPartner =
      primitives.find((p) => p.id !== parentB.id && p.id !== parentA.id) ?? primitives[0];
    setParentA(frozen);
    setParentB(nextPartner);
    syncLiveHybridToSelected(frozen, nextPartner, breeding);
  }, [liveHybrid, recordLineage, primitives, parentA.id, parentB.id, breeding, syncLiveHybridToSelected]);

  const handleAddHybridToCanvas = useCallback(() => {
    const frozen: ShapeDNA = {
      ...liveHybrid,
      id: `hybrid-g${liveHybrid.generation}-${Date.now()}`,
    };
    handleAddShapeToCanvas(frozen);
  }, [liveHybrid, handleAddShapeToCanvas]);

  const handleRandomizePair = useCallback(() => {
    const pool = [...primitives, ...lineageHistory.slice(0, 6)];
    const a = pool[Math.floor(Math.random() * pool.length)];
    let b = pool[Math.floor(Math.random() * pool.length)];
    if (b.id === a.id && pool.length > 1) {
      b = pool[(pool.indexOf(a) + 3) % pool.length];
    }
    const allModes = BREED_MODES.map((m) => m.id);
    const nextBreeding: BreedingParams = {
      ...breeding,
      mode: allModes[Math.floor(Math.random() * allModes.length)],
      ratio: 28 + Math.floor(Math.random() * 48),
      rotationB: Math.floor(Math.random() * 8) * 45,
      mathOrder: 3 + Math.floor(Math.random() * 8),
      mathVariant: Math.floor(Math.random() * 6),
      mathSeed: Math.floor(Math.random() * 999999) + 1,
    };
    setParentA(a);
    setParentB(b);
    setBreeding(nextBreeding);
    syncLiveHybridToSelected(a, b, nextBreeding);
  }, [primitives, lineageHistory, breeding, syncLiveHybridToSelected]);

  const handleChangeShapeModifiers = useCallback(
    (patch: Partial<ShapeModifiers>) => {
      if (!selectedElementId) return;
      commitElements((prev) =>
        prev.map((el) => {
          if (el.id !== selectedElementId) return el;
          const updatedShape = applyModifiersToShape(el.shape, patch);
          return { ...el, name: updatedShape.name, shape: updatedShape };
        })
      );
    },
    [selectedElementId, commitElements]
  );

  const handleUploadFile = useCallback(async (file: File) => {
    try {
      const asset = await processUploadedAsset(file);
      setUploadedAssets((prev) => [asset, ...prev]);
      if (asset.wasDownscaled) {
        setUploadNotice(
          `Image (${asset.originalWidth}×${asset.originalHeight}px) auto-optimized to ${asset.workingWidth}×${asset.workingHeight}px to keep the canvas responsive.`
        );
      } else {
        setUploadNotice(
          `Traced "${asset.name}" silhouette — ready to breed as Parent A/B or mask inside shapes.`
        );
      }
    } catch (err) {
      setUploadNotice(err instanceof Error ? err.message : 'Failed to process uploaded image.');
    }
  }, []);

  const handleAddImageMaskedElement = useCallback(
    (asset: UploadedAsset) => {
      const id = `el-img-${Date.now()}`;
      const newEl: CanvasElement = {
        id,
        name: asset.name,
        shape: liveHybrid,
        x: artboardSize / 2,
        y: artboardSize / 2,
        scale: 0.9,
        rotation: 0,
        visible: true,
        locked: false,
        style: { ...defaultStyle },
        overlapMode: 'normal',
        extrude3D: { ...DEFAULT_EXTRUDE_3D },
        transformEffect: { ...DEFAULT_TRANSFORM_EFFECT },
        imageFillUrl: asset.previewUrl,
        imageFillScale: 1,
        imageTint: defaultStyle.fillColor,
        imageTintOpacity: 0,
      };
      commitElements((prev) => [...prev, newEl]);
      setSelectedElementId(id);
      setMobileDrawer('none');
    },
    [liveHybrid, artboardSize, defaultStyle, commitElements]
  );

  const handleUpdateElement = useCallback(
    (id: string, patch: Partial<CanvasElement>, commit = true) => {
      if (commit) {
        commitElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)));
      } else {
        setElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)));
      }
    },
    [commitElements]
  );

  const handleChangeStyle = useCallback(
    (patch: Partial<ElementStyle>) => {
      setDefaultStyle((prev) => ({ ...prev, ...patch }));
      if (selectedElementId) {
        commitElements((prev) =>
          prev.map((el) =>
            el.id === selectedElementId ? { ...el, style: { ...el.style, ...patch } } : el
          )
        );
      }
    },
    [selectedElementId, commitElements]
  );

  const handleChangeArtboardSize = useCallback(
    (nextSize: number) => {
      const ratio = nextSize / artboardSize;
      setArtboardSize(nextSize);
      setElements((prev) =>
        prev.map((el) => ({
          ...el,
          x: Number((el.x * ratio).toFixed(1)),
          y: Number((el.y * ratio).toFixed(1)),
        }))
      );
      setBatchConfig((prev) => ({ ...prev, artboardSize: nextSize }));
    },
    [artboardSize]
  );

  const handleReorderElement = useCallback(
    (id: string, dir: 'up' | 'down') => {
      commitElements((prev) => {
        const idx = prev.findIndex((el) => el.id === id);
        if (idx < 0) return prev;
        const swapIdx = dir === 'up' ? idx + 1 : idx - 1;
        if (swapIdx < 0 || swapIdx >= prev.length) return prev;
        const copy = [...prev];
        [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
        return copy;
      });
    },
    [commitElements]
  );

  // Preset Handlers
  const handleSaveCurrentPreset = useCallback(
    (name: string, description: string) => {
      const sample = selectedElement ? selectedElement.shape : liveHybrid;
      const activeStyle = selectedElement ? selectedElement.style : defaultStyle;
      const preset: StudioPreset = {
        id: `preset-${Date.now()}`,
        name,
        description,
        createdAt: Date.now(),
        breeding: { ...breeding },
        style: { ...activeStyle },
        artboardSize,
        artboardBg,
        palette: [...batchConfig.palette],
        sampleShape: sample,
        gridMap: { ...gridMap },
      };
      setUserPresets((prev) => {
        const next = [preset, ...prev];
        saveUserPresets(next);
        return next;
      });
    },
    [selectedElement, liveHybrid, defaultStyle, breeding, artboardSize, artboardBg, batchConfig.palette, gridMap]
  );

  const handleApplyPreset = useCallback(
    (preset: StudioPreset) => {
      setBreeding({ ...preset.breeding });
      setDefaultStyle({ ...preset.style });
      setArtboardBg(preset.artboardBg);
      if (preset.gridMap) {
        setGridMap({ ...preset.gridMap });
      }
      handleChangeArtboardSize(preset.artboardSize);
      setBatchConfig((prev) => ({
        ...prev,
        artboardSize: preset.artboardSize,
        backgroundColor: preset.artboardBg,
        palette: [...preset.palette],
      }));
      if (selectedElementId) {
        commitElements((prev) =>
          prev.map((el) =>
            el.id === selectedElementId
              ? { ...el, style: { ...preset.style }, shape: preset.sampleShape, name: preset.name }
              : el
          )
        );
      } else {
        handleAddShapeToCanvas(preset.sampleShape);
      }
      setActiveTab('canvas');
    },
    [handleChangeArtboardSize, selectedElementId, commitElements, handleAddShapeToCanvas]
  );

  const handleDeletePreset = useCallback((id: string) => {
    setUserPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveUserPresets(next);
      return next;
    });
  }, []);

  const handleImportPresetsJson = useCallback((imported: StudioPreset[]) => {
    setUserPresets((prev) => {
      const valid = imported.filter(
        (p) => p && typeof p.name === 'string' && p.breeding && p.style && p.sampleShape
      );
      const merged = [
        ...valid.map((p, idx) => ({
          ...p,
          id: `imported-${Date.now()}-${idx}`,
          isBuiltIn: false,
        })),
        ...prev,
      ];
      saveUserPresets(merged);
      return merged;
    });
  }, []);

  const handleSendBatchItemToCanvas = useCallback(
    (item: BatchItem) => {
      const id = `el-batch-${Date.now()}`;
      const newEl: CanvasElement = {
        id,
        name: item.name,
        shape: item.shape,
        x: artboardSize / 2,
        y: artboardSize / 2,
        scale: 0.9,
        rotation: item.rotation,
        visible: true,
        locked: false,
        style: { ...item.style },
        overlapMode: 'normal',
        extrude3D: { ...DEFAULT_EXTRUDE_3D },
        transformEffect: { ...DEFAULT_TRANSFORM_EFFECT },
      };
      commitElements((prev) => [...prev, newEl]);
      setSelectedElementId(id);
      recordLineage(item.shape);
      setActiveTab('canvas');
    },
    [artboardSize, commitElements, recordLineage]
  );

  const batchAnchorShape = selectedElement ? selectedElement.shape : liveHybrid;
  const batchPartnerPool = useMemo(
    () => [...primitives, ...uploadedAssets.map((a) => a.tracedShape), ...lineageHistory.slice(0, 6)],
    [primitives, uploadedAssets, lineageHistory]
  );

  const compact = appearance.density === 'compact';

  const libraryPanelNode = (
    <LibrarySidebar
      primitives={primitives}
      lineageHistory={lineageHistory}
      uploadedAssets={uploadedAssets}
      elements={elements}
      selectedElementId={selectedElementId}
      parentAId={parentA.id}
      parentBId={parentB.id}
      compact={compact}
      onAddShapeToCanvas={(shape) => handleAddShapeToCanvas(shape)}
      onAssignParent={handleAssignParent}
      onUploadFile={handleUploadFile}
      onAddImageMaskedElement={handleAddImageMaskedElement}
      onSelectElement={(id) => {
        setSelectedElementId(id);
        setMobileDrawer('none');
      }}
      onToggleVisibility={(id) => {
        const found = elements.find((el) => el.id === id);
        if (found) handleUpdateElement(id, { visible: !found.visible }, true);
      }}
      onToggleLock={(id) => {
        const found = elements.find((el) => el.id === id);
        if (found) handleUpdateElement(id, { locked: !found.locked }, true);
      }}
      onDuplicateElement={(id) => {
        const found = elements.find((el) => el.id === id);
        if (!found) return;
        const copy: CanvasElement = {
          ...found,
          id: `el-${Date.now()}`,
          name: `${found.name} Copy`,
          x: Math.min(artboardSize, found.x + artboardSize * 0.06),
          y: Math.min(artboardSize, found.y + artboardSize * 0.06),
        };
        commitElements((prev) => [...prev, copy]);
        setSelectedElementId(copy.id);
      }}
      onDeleteElement={(id) => {
        commitElements((prev) => prev.filter((el) => el.id !== id));
        if (selectedElementId === id) setSelectedElementId(null);
      }}
      onReorderElement={handleReorderElement}
      uploadNotice={uploadNotice}
      onDismissUploadNotice={() => setUploadNotice(null)}
    />
  );

  const inspectorPanelNode = (
    <InspectorPanel
      breeding={breeding}
      gridMap={gridMap}
      selectedElement={selectedElement}
      defaultStyle={defaultStyle}
      uploadedAssets={uploadedAssets}
      compact={compact}
      onChangeBreeding={handleChangeBreeding}
      onChangeGridMap={(patch) => setGridMap((prev) => ({ ...prev, ...patch }))}
      onChangeShapeModifiers={handleChangeShapeModifiers}
      onChangeStyle={handleChangeStyle}
      onUpdateSelectedElement={(patch, commit = true) => {
        if (selectedElementId) handleUpdateElement(selectedElementId, patch, commit);
      }}
      onOpenTransformEffect={() => setTransformModalOpen(true)}
    />
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-neutral-50 dark:bg-[#0D0F12] text-neutral-900 dark:text-neutral-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-5 bg-white dark:bg-[#13161B] border-b border-neutral-200 dark:border-[#252A33] z-20">
        <button
          type="button"
          onClick={() => setActiveTab('canvas')}
          className="text-base font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0 focus:outline-none"
        >
          ShapeX
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'canvas', label: 'Canvas' },
              { id: 'batch', label: 'Asset Pack' },
              { id: 'presets', label: 'Presets' },
            ] as const
          ).map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                {nav.label}
                {active && (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--accent)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAppearanceOpen(true)}
            className="py-4 text-sm font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 transition-colors whitespace-nowrap shrink-0"
          >
            Appearance
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors whitespace-nowrap shrink-0"
          >
            Export
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      {activeTab === 'canvas' && (
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {appearance.layout !== 'focus' && (
            <div className="hidden lg:block w-[272px] shrink-0 h-full border-r border-neutral-200 dark:border-[#252A33]">
              {appearance.layout === 'swapped' ? inspectorPanelNode : libraryPanelNode}
            </div>
          )}

          <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
            <div
              className={`${
                appearance.layout === 'focus' ? 'flex' : 'flex lg:hidden'
              } items-center justify-between px-3 py-1.5 bg-neutral-100/90 dark:bg-[#161920] border-b border-neutral-200 dark:border-[#252A33]`}
            >
              <button
                type="button"
                onClick={() =>
                  setMobileDrawer((d) => (d === 'library' ? 'none' : 'library'))
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-white dark:bg-[#1E232B] border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-200"
              >
                <PanelLeft className="w-3.5 h-3.5" />
                <span>Shapes & Layers</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setMobileDrawer((d) => (d === 'inspector' ? 'none' : 'inspector'))
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-white dark:bg-[#1E232B] border border-neutral-200 dark:border-[#2A303B] text-neutral-700 dark:text-neutral-200"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>
            </div>

            <CanvasStage
              elements={elements}
              selectedElementId={selectedElementId}
              artboardSize={artboardSize}
              artboardBg={artboardBg}
              gridPattern={appearance.gridPattern}
              gridMap={gridMap}
              theme={appearance.theme}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onSelectElement={setSelectedElementId}
              onUpdateElement={handleUpdateElement}
              onDeleteSelected={() => {
                if (!selectedElementId) return;
                commitElements((prev) => prev.filter((el) => el.id !== selectedElementId));
                setSelectedElementId(null);
              }}
              onDropNewShape={(shape, x, y) => handleAddShapeToCanvas(shape, x, y)}
              onDropBreedOnElement={handleDropBreedOnElement}
              onChangeArtboardSize={handleChangeArtboardSize}
              onChangeArtboardBg={setArtboardBg}
              onToggleGridMap={() => setGridMap((prev) => ({ ...prev, enabled: !prev.enabled }))}
              onOpenTransformEffect={() => setTransformModalOpen(true)}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onToggleTheme={() =>
                updateAppearance({ theme: appearance.theme === 'dark' ? 'light' : 'dark' })
              }
            />

            <BreedingDock
              parentA={parentA}
              parentB={parentB}
              hybridResult={liveHybrid}
              activeStyle={selectedElement ? selectedElement.style : defaultStyle}
              gridMap={gridMap}
              onDropToSlot={handleAssignParent}
              onSwapParents={handleSwapParents}
              onPromoteHybridToParentA={handlePromoteHybridToParentA}
              onAddHybridToCanvas={handleAddHybridToCanvas}
              onRandomizePair={handleRandomizePair}
            />
          </div>

          {appearance.layout !== 'focus' && (
            <div className="hidden lg:block w-[294px] shrink-0 h-full border-l border-neutral-200 dark:border-[#252A33]">
              {appearance.layout === 'swapped' ? libraryPanelNode : inspectorPanelNode}
            </div>
          )}

          {mobileDrawer !== 'none' && (
            <div className="fixed inset-0 z-40 flex">
              <div
                className="fixed inset-0 bg-black/35"
                onClick={() => setMobileDrawer('none')}
                aria-hidden="true"
              />
              <div
                className={`relative z-10 w-[294px] max-w-[85vw] h-full shadow-2xl ${
                  mobileDrawer === 'inspector' ? 'ml-auto' : ''
                }`}
              >
                {mobileDrawer === 'library' ? libraryPanelNode : inspectorPanelNode}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'batch' && (
        <BatchSetView
          anchorShape={batchAnchorShape}
          partnerPool={batchPartnerPool}
          baseStyle={selectedElement ? selectedElement.style : defaultStyle}
          baseBreeding={breeding}
          gridMap={gridMap}
          config={batchConfig}
          theme={appearance.theme}
          onChangeConfig={(patch) => setBatchConfig((prev) => ({ ...prev, ...patch }))}
          onSendItemToCanvas={handleSendBatchItemToCanvas}
        />
      )}

      {activeTab === 'presets' && (
        <PresetsView
          builtInPresets={builtInPresets}
          userPresets={userPresets}
          onSaveCurrentPreset={handleSaveCurrentPreset}
          onApplyPreset={handleApplyPreset}
          onDeletePreset={handleDeletePreset}
          onImportPresetsJson={handleImportPresetsJson}
        />
      )}

      {/* Modals & Drawers */}
      <AppearanceDrawer
        open={appearanceOpen}
        settings={appearance}
        onChange={updateAppearance}
        onClose={() => setAppearanceOpen(false)}
      />

      <ExportModal
        open={exportOpen}
        elements={elements}
        artboardSize={artboardSize}
        artboardBg={artboardBg}
        gridMap={gridMap}
        theme={appearance.theme}
        onClose={() => setExportOpen(false)}
        onOpenBatchSet={() => setActiveTab('batch')}
      />

      {selectedElement && (
        <TransformEffectModal
          open={transformModalOpen}
          value={selectedElement.transformEffect ?? DEFAULT_TRANSFORM_EFFECT}
          elementName={selectedElement.name}
          onLivePreview={(next) =>
            handleUpdateElement(selectedElement.id, { transformEffect: next }, false)
          }
          onConfirm={(next) => {
            handleUpdateElement(selectedElement.id, { transformEffect: next }, true);
            setTransformModalOpen(false);
          }}
          onCancel={(original) => {
            handleUpdateElement(selectedElement.id, { transformEffect: original }, false);
            setTransformModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
