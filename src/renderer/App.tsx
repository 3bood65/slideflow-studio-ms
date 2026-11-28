import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Presentation, Sparkles } from 'lucide-react';
import type {
  AppMode,
  ImageElement,
  ShapeKind,
  SlideBackground,
  SlideElement,
  SlideFlowDocument,
  SlideLayoutKind,
  SlideModel,
} from '@shared/documentModel';
import type {
  DisplayDescriptor,
  DisplayPreferences,
  FileOpenResult,
  LivePresenterState,
  RecoveryEntry,
} from '@shared/ipc';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '@shared/settings';
import { AnnotationStore, DEFAULT_ANNOTATION_SETTINGS, type AnnotationToolSettings } from '@engine/annotations/annotationEngine';
import {
  cloneElementWithNewIds,
  createBlankDocument,
  createLineConnectorElement,
  createShapeElement,
  createTextElement,
  makeId,
} from '@engine/document/documentFactory';
import { HistoryManager } from '@engine/editor/historyManager';
import {
  alignElements,
  distributeElements,
  groupSelectedElements,
  reorderElementZOrder,
  translateElement,
  ungroupSelectedElements,
  type AlignMode,
} from '@engine/editor/selectionEngine';
import {
  addSlideAt,
  changeSlideBackground,
  changeSlideDimensions,
  changeSlideLayout,
  createSectionAtSlide,
  deleteSlidesByIds,
  duplicateSlidesByIds,
  insertClonedSlidesFromSource,
  renameSlide,
  reorderSlidesByIds,
  setSlideHidden,
} from '@engine/editor/slideOperations';
import { exportSlideToImageBytes, exportSlidesToPdfBytes } from '@engine/export/exportEngine';
import { loadDocumentFromBase64, loadDocumentFromBytes, uint8ArrayToBase64 } from '@engine/parser/documentLoader';
import { SlideRenderer, type RenderDiagnostics } from '@engine/renderer/slideRenderer';
import { exportDocumentToPptxBase64 } from '@engine/serializer/pptxWriter';
import {
  actualSize,
  fitHeight,
  fitSlide,
  fitWidth,
  percentToZoom,
  stepZoomPreset,
  zoomAtPoint,
  type ViewportState,
} from '@engine/zoom/zoomEngine';
import { AnnotationToolbar } from './components/AnnotationToolbar';
import { BottomBar } from './components/BottomBar';
import {
  DisplayManagerDialog,
  ExportDialog,
  RecoveryDialog,
  SettingsDialog,
  WarningsDialog,
} from './components/Dialogs';
import { LeftSidebar } from './components/LeftSidebar';
import { PresenterDashboard } from './components/PresenterDashboard';
import { RightInspector } from './components/RightInspector';
import { SlideCanvas, type EditCanvasTool } from './components/SlideCanvas';
import { TopBar } from './components/TopBar';

interface OpenDocSession {
  doc: SlideFlowDocument;
  history: HistoryManager;
  activeSlideIndex: number;
  selectedSlideIds: string[];
  selectedElementIds: string[];
}

function createWelcomeShowcaseDoc(): SlideFlowDocument {
  const doc = createBlankDocument('SlideFlow Studio Showcase');
  const s1 = doc.slides[0];
  s1.title = 'Welcome to SlideFlow Studio';
  s1.background = {
    type: 'gradient',
    color: '#0F172A',
    gradientAngle: 135,
    gradientStops: [
      { offset: 0, color: '#0F172A' },
      { offset: 1, color: '#1E3A8A' },
    ],
    opacity: 1,
  };
  s1.elements = [
    createTextElement(64, 130, 832, 86, 'SlideFlow Studio', {
      fontSize: 50,
      bold: true,
      color: '#FFFFFF',
      align: 'center',
      placeholderType: 'ctrTitle',
    }),
    createTextElement(
      110,
      236,
      740,
      74,
      'Professional PowerPoint Reader, 10%–3600% Vector Zoom, Smart Board, Multi-Display Presenter & Lightweight Editor',
      {
        fontSize: 20,
        color: '#BFDBFE',
        align: 'center',
        placeholderType: 'subTitle',
      }
    ),
    createShapeElement('roundRect', 320, 344, 320, 56, '#3B82F6', '#60A5FA'),
  ];
  const badgeShape = s1.elements[2];
  if (badgeShape.type === 'shape') {
    badgeShape.paragraphs = [
      {
        id: makeId('p'),
        align: 'center',
        listType: 'none',
        level: 0,
        lineSpacing: 1.2,
        spaceBefore: 0,
        spaceAfter: 0,
        runs: [
          {
            id: makeId('r'),
            text: 'Scroll / Pinch up to 3600% · Switch Modes Above',
            fontFamily: 'Inter',
            fontSize: 13,
            bold: true,
            color: '#FFFFFF',
          },
        ],
      },
    ];
  }
  s1.notes =
    'Welcome to SlideFlow Studio!\n\nTry zooming up to 3600% with the mouse wheel or trackpad pinch, or switch to Edit Mode, Smart Board Mode, or Presenter Mode.';

  const add2 = addSlideAt(doc, 'titleAndContent', 1);
  const s2 = add2.doc.slides[1];
  s2.title = 'Vector Precision & Architecture';
  s2.elements = [
    createTextElement(56, 36, 848, 56, 'Architecture & Vector Zoom Pipeline', {
      fontSize: 30,
      bold: true,
      placeholderType: 'title',
    }),
    createShapeElement('diagramProcess', 56, 120, 848, 160, '#2563EB', '#1D4ED8'),
    {
      id: makeId('cht'),
      type: 'chart',
      name: 'Zoom Clarity Benchmark',
      x: 56,
      y: 300,
      width: 480,
      height: 200,
      rotation: 0,
      opacity: 1,
      chartKind: 'column',
      title: 'Frame Time (ms) Across Zoom Levels',
      categories: ['10%', '100%', '800%', '2400%', '3600%'],
      series: [
        { name: 'Vector Viewport Engine', color: '#3B82F6', values: [2.1, 2.8, 3.0, 2.6, 2.4] },
      ],
    },
    createTextElement(560, 304, 344, 196, '• Viewport-clipped vector rendering\n• Image pyramid mipmap caching\n• Independent Audience Display\n• Non-destructive PPTX round-trip\n• Full Undo / Redo history', {
      fontSize: 16,
      color: '#1E293B',
    }),
  ];
  s2.notes = 'Slide 2 demonstrates vector diagrams, charts, and viewport-culled rendering.';
  add2.doc.dirty = false;
  return add2.doc;
}

export const App: React.FC = () => {
  const renderer = useMemo(() => new SlideRenderer(), []);
  const annotationStore = useMemo(() => new AnnotationStore(), []);

  const [sessions, setSessions] = useState<OpenDocSession[]>(() => {
    const initial = createWelcomeShowcaseDoc();
    return [
      {
        doc: initial,
        history: new HistoryManager(),
        activeSlideIndex: 0,
        selectedSlideIds: [initial.slides[0].id],
        selectedElementIds: [],
      },
    ];
  });
  const [activeDocId, setActiveDocId] = useState<string>(() => sessions[0].doc.id);
  const [mode, setMode] = useState<AppMode>('reading');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [displays, setDisplays] = useState<DisplayDescriptor[]>([]);
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPreferences>(DEFAULT_APP_SETTINGS.displays);

  const [viewport, setViewport] = useState<ViewportState>(() =>
    fitSlide(920, 620, 960, 540, 36)
  );
  const [diagnostics, setDiagnostics] = useState<RenderDiagnostics | null>(null);
  const [editTool, setEditTool] = useState<EditCanvasTool>('select');

  const [annotationSettings, setAnnotationSettings] = useState<AnnotationToolSettings>(DEFAULT_ANNOTATION_SETTINGS);
  const [annotationsVersion, setAnnotationsVersion] = useState(0);

  const [elementClipboard, setElementClipboard] = useState<SlideElement[]>([]);
  const [slideClipboard, setSlideClipboard] = useState<{ slides: SlideModel[]; sourceDoc: SlideFlowDocument } | null>(null);

  // Dialog states
  const [exportOpen, setExportOpen] = useState(false);
  const [displaysOpen, setDisplaysOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [recoveryEntries, setRecoveryEntries] = useState<RecoveryEntry[]>([]);
  const [sampleFiles, setSampleFiles] = useState<Array<{ name: string; path: string }>>([]);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Live Presenter & Audience state
  const [liveAudienceDoc, setLiveAudienceDoc] = useState<SlideFlowDocument | null>(null);
  const [presenterState, setPresenterState] = useState<LivePresenterState>({
    isPresenting: false,
    documentId: null,
    currentSlideIndex: 0,
    totalSlides: 2,
    outputState: 'normal',
    showPointer: true,
    laserPoint: null,
    spotlightPoint: null,
    magnifierPoint: null,
    audienceDisplayId: null,
    presenterDisplayId: null,
    windowedAudience: false,
    mirrorMode: false,
    audienceConnected: false,
    audienceViewport: { zoom: 1, panX: 0, panY: 0 },
    elapsedSeconds: 0,
    countdownSeconds: 15 * 60,
    timerRunning: false,
    hasPendingEdits: false,
  });

  const activeSession = useMemo(
    () => sessions.find((s) => s.doc.id === activeDocId) ?? sessions[0],
    [sessions, activeDocId]
  );
  const activeDoc = activeSession.doc;
  const activeSlide = activeDoc.slides[activeSession.activeSlideIndex] ?? activeDoc.slides[0];
  const selectedElements = useMemo(
    () => activeSlide.elements.filter((e) => activeSession.selectedElementIds.includes(e.id)),
    [activeSlide, activeSession.selectedElementIds]
  );

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  // Apply theme token attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Load initial settings, displays, recovery snapshots, and sample deck
  useEffect(() => {
    const api = window.slideflow;
    if (!api) return;

    void api.loadSettings().then((loaded) => {
      setSettings(loaded);
      setDisplayPrefs(loaded.displays);
    });
    void api.getDisplays().then(setDisplays);
    void api.getDisplayPreferences().then(setDisplayPrefs);
    void api.listRecoveries().then((entries) => {
      if (entries.length > 0) setRecoveryEntries(entries);
    });
    void api.listSampleFiles().then(setSampleFiles);
    void api.consumePendingFile().then((pending) => {
      if (pending) void openFileResult(pending);
    });

    const unsubDisp = api.onDisplaysChanged((nextDisplays, reason) => {
      setDisplays(nextDisplays);
      if (reason.startsWith('display-removed:')) {
        showToast('External display disconnected — presentation state preserved.');
      } else if (reason.startsWith('display-added:')) {
        showToast('New display detected.');
      }
    });

    const unsubAudClosed = api.onAudienceClosed(() => {
      setPresenterState((prev) => ({ ...prev, audienceConnected: false }));
    });

    const unsubOpenReq = api.onOpenFileRequest((file) => {
      void openFileResult(file);
    });

    return () => {
      unsubDisp();
      unsubAudClosed();
      unsubOpenReq();
    };
  }, []);

  // Temporary ink pruning timer
  useEffect(() => {
    const id = window.setInterval(() => {
      if (annotationStore.pruneExpiredTemporary(5000)) {
        setAnnotationsVersion((v) => v + 1);
      }
    }, 800);
    return () => window.clearInterval(id);
  }, [annotationStore]);

  // Presenter elapsed & countdown timer
  useEffect(() => {
    if (!presenterState.timerRunning) return;
    const id = window.setInterval(() => {
      setPresenterState((prev) => ({
        ...prev,
        elapsedSeconds: prev.elapsedSeconds + 1,
        countdownSeconds: Math.max(0, prev.countdownSeconds - 1),
      }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [presenterState.timerRunning]);

  // Autosave recovery snapshot for dirty documents
  useEffect(() => {
    if (!settings.autosaveEnabled || !window.slideflow) return;
    const intervalMs = Math.max(10, settings.autosaveIntervalSec) * 1000;
    const id = window.setInterval(() => {
      for (const s of sessions) {
        if (s.doc.dirty) {
          // Omit giant originalPptxBase64 from fast JSON recovery snapshot if needed or keep lightweight
          const lightweight: SlideFlowDocument = { ...s.doc, originalPptxBase64: undefined };
          void window.slideflow.writeRecovery({
            docId: s.doc.id,
            title: s.doc.title,
            filePath: s.doc.filePath,
            savedAt: Date.now(),
            documentJson: JSON.stringify(lightweight),
          });
        }
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [sessions, settings.autosaveEnabled, settings.autosaveIntervalSec]);

  // Sync audience display whenever presenter state, live doc, or annotations change
  useEffect(() => {
    if (!window.slideflow || !presenterState.audienceConnected) return;
    const docForAudience = liveAudienceDoc ?? activeDoc;
    window.slideflow.syncAudienceState({
      document: docForAudience,
      annotations: annotationStore.getAll(),
      presenterState,
    });
  }, [presenterState, liveAudienceDoc, activeDoc, annotationsVersion, annotationStore]);

  const updateActiveSession = useCallback(
    (updater: (sess: OpenDocSession) => OpenDocSession) => {
      setSessions((prev) => prev.map((s) => (s.doc.id === activeDoc.id ? updater(s) : s)));
    },
    [activeDoc.id]
  );

  const commitDocMutation = useCallback(
    (label: string, mutator: (doc: SlideFlowDocument) => SlideFlowDocument, nextSelection?: string[], nextSlideIndex?: number) => {
      updateActiveSession((sess) => {
        const nextDoc = sess.history.commitTransform(sess.doc, label, mutator);
        const safeIdx = Math.max(0, Math.min(nextDoc.slides.length - 1, nextSlideIndex ?? sess.activeSlideIndex));
        return {
          ...sess,
          doc: nextDoc,
          activeSlideIndex: safeIdx,
          selectedElementIds: nextSelection ?? sess.selectedElementIds,
        };
      });
      if (presenterState.isPresenting) {
        setPresenterState((prev) => ({ ...prev, hasPendingEdits: true }));
      }
    },
    [updateActiveSession, presenterState.isPresenting]
  );

  const openFileResult = useCallback(async (file: FileOpenResult) => {
    try {
      const parsed = await loadDocumentFromBase64(file.base64, {
        filePath: file.filePath,
        fileName: file.fileName,
        extension: file.extension,
      });
      setSessions((prev) => [
        ...prev,
        {
          doc: parsed,
          history: new HistoryManager(),
          activeSlideIndex: 0,
          selectedSlideIds: parsed.slides[0] ? [parsed.slides[0].id] : [],
          selectedElementIds: [],
        },
      ]);
      setActiveDocId(parsed.id);
      setViewport((vp) => fitSlide(vp.viewportWidth, vp.viewportHeight, parsed.slideWidth, parsed.slideHeight, 32));
      if (parsed.warnings.length > 0) {
        showToast(`Loaded "${parsed.title}" (${parsed.warnings.length} compatibility notice(s))`);
      } else {
        showToast(`Opened "${parsed.title}"`);
      }

      if (window.slideflow) {
        setSettings((prev) => {
          const nextRecent = [
            { filePath: file.filePath, title: parsed.title, openedAt: Date.now(), lastSlideIndex: 0 },
            ...prev.recentFiles.filter((r) => r.filePath !== file.filePath),
          ].slice(0, 12);
          const next = { ...prev, recentFiles: nextRecent };
          void window.slideflow.saveSettings(next);
          return next;
        });
      }
    } catch (err) {
      showToast(`Failed to open file: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [showToast]);

  const handleOpenFileDialog = useCallback(async () => {
    if (!window.slideflow) return;
    const res = await window.slideflow.openPresentationDialog();
    if (res) await openFileResult(res);
  }, [openFileResult]);

  const handleSaveAs = useCallback(async () => {
    const base64 = await exportDocumentToPptxBase64(activeDoc);
    if (!window.slideflow) return;
    const savedPath = await window.slideflow.saveFileDialog({
      defaultPath: `${activeDoc.title}.pptx`,
      base64,
      filters: [{ name: 'PowerPoint Presentation', extensions: ['pptx'] }],
    });
    if (savedPath) {
      updateActiveSession((sess) => ({
        ...sess,
        doc: {
          ...sess.doc,
          filePath: savedPath,
          sourceFormat: 'pptx',
          readOnlySource: false,
          dirty: false,
          originalPptxBase64: base64,
        },
      }));
      void window.slideflow.clearRecovery(activeDoc.id);
      showToast(`Saved "${savedPath.split(/[\\/]/).pop()}"`);
    }
  }, [activeDoc, updateActiveSession, showToast]);

  const handleSave = useCallback(async () => {
    if (!window.slideflow) return;
    if (!activeDoc.filePath || activeDoc.sourceFormat !== 'pptx' || activeDoc.readOnlySource) {
      await handleSaveAs();
      return;
    }
    const decision = await window.slideflow.confirmOverwriteOriginal(
      activeDoc.filePath.split(/[\\/]/).pop() ?? activeDoc.title,
      'Original file protection is active. You can save a new .pptx copy or explicitly confirm overwriting the original file.'
    );
    if (decision === 'cancel') return;
    if (decision === 'save-copy') {
      await handleSaveAs();
      return;
    }
    const base64 = await exportDocumentToPptxBase64(activeDoc);
    await window.slideflow.writeFileDirect(activeDoc.filePath, base64);
    updateActiveSession((sess) => ({
      ...sess,
      doc: { ...sess.doc, dirty: false, originalPptxBase64: base64 },
    }));
    void window.slideflow.clearRecovery(activeDoc.id);
    showToast('Saved changes to original PPTX.');
  }, [activeDoc, handleSaveAs, updateActiveSession, showToast]);

  const handleUndo = useCallback(() => {
    updateActiveSession((sess) => {
      if (!sess.history.canUndo) return sess;
      const restored = sess.history.undo(sess.doc);
      return {
        ...sess,
        doc: restored,
        activeSlideIndex: Math.min(sess.activeSlideIndex, Math.max(0, restored.slides.length - 1)),
        selectedElementIds: [],
      };
    });
  }, [updateActiveSession]);

  const handleRedo = useCallback(() => {
    updateActiveSession((sess) => {
      if (!sess.history.canRedo) return sess;
      const reapplied = sess.history.redo(sess.doc);
      return {
        ...sess,
        doc: reapplied,
        activeSlideIndex: Math.min(sess.activeSlideIndex, Math.max(0, reapplied.slides.length - 1)),
        selectedElementIds: [],
      };
    });
  }, [updateActiveSession]);

  const handleSelectSlide = useCallback(
    (index: number, multiMode: 'single' | 'toggle' | 'range' = 'single') => {
      const clamped = Math.max(0, Math.min(activeDoc.slides.length - 1, index));
      const targetId = activeDoc.slides[clamped]?.id;
      if (!targetId) return;

      updateActiveSession((sess) => {
        let nextSel = [targetId];
        if (multiMode === 'toggle') {
          nextSel = sess.selectedSlideIds.includes(targetId)
            ? sess.selectedSlideIds.filter((id) => id !== targetId)
            : [...sess.selectedSlideIds, targetId];
          if (nextSel.length === 0) nextSel = [targetId];
        } else if (multiMode === 'range') {
          const a = Math.min(sess.activeSlideIndex, clamped);
          const b = Math.max(sess.activeSlideIndex, clamped);
          nextSel = sess.doc.slides.slice(a, b + 1).map((s) => s.id);
        }
        return {
          ...sess,
          activeSlideIndex: clamped,
          selectedSlideIds: nextSel,
          selectedElementIds: [],
        };
      });

      if (presenterState.isPresenting) {
        setPresenterState((prev) => ({
          ...prev,
          currentSlideIndex: clamped,
          totalSlides: activeDoc.slides.length,
        }));
      }
    },
    [activeDoc.slides, updateActiveSession, presenterState.isPresenting]
  );

  const handleStartPresentation = useCallback(
    async (fromCurrent: boolean) => {
      const startIdx = fromCurrent ? activeSession.activeSlideIndex : 0;
      setLiveAudienceDoc(structuredClone(activeDoc));
      setMode('presenter');
      let audienceConnected = presenterState.audienceConnected;
      if (window.slideflow) {
        await window.slideflow.openAudienceWindow(displayPrefs.windowedAudience);
        audienceConnected = true;
      }
      setPresenterState((prev) => ({
        ...prev,
        isPresenting: true,
        documentId: activeDoc.id,
        currentSlideIndex: startIdx,
        totalSlides: activeDoc.slides.length,
        outputState: 'normal',
        timerRunning: true,
        audienceConnected,
        hasPendingEdits: false,
      }));
      handleSelectSlide(startIdx, 'single');
    },
    [activeSession.activeSlideIndex, activeDoc, presenterState.audienceConnected, displayPrefs.windowedAudience, handleSelectSlide]
  );

  const handleEndPresentation = useCallback(async () => {
    if (window.slideflow) {
      await window.slideflow.closeAudienceWindow();
    }
    setLiveAudienceDoc(null);
    setPresenterState((prev) => ({
      ...prev,
      isPresenting: false,
      timerRunning: false,
      audienceConnected: false,
      outputState: 'normal',
      hasPendingEdits: false,
    }));
    setMode('reading');
  }, []);

  const handleChangeMode = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === 'presenter') {
        void handleStartPresentation(true);
      } else {
        setMode(nextMode);
      }
    },
    [handleStartPresentation]
  );

  // Insert element helpers
  const insertElementOnActiveSlide = useCallback(
    (el: SlideElement, label: string) => {
      commitDocMutation(
        label,
        (doc) => ({
          ...doc,
          slides: doc.slides.map((s, idx) =>
            idx === activeSession.activeSlideIndex ? { ...s, elements: [...s.elements, el], dirty: true } : s
          ),
        }),
        [el.id]
      );
    },
    [commitDocMutation, activeSession.activeSlideIndex]
  );

  const handleInsertImageFile = useCallback(
    async (file: FileOpenResult, replaceElementId?: string) => {
      const ext = file.extension.toLowerCase();
      const mimeMap: Record<string, string> = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        svg: 'image/svg+xml',
        webp: 'image/webp',
        gif: 'image/gif',
      };
      const mimeType = mimeMap[ext] ?? 'image/png';
      const assetId = makeId('asset');

      // Measure natural dimensions
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 320, h: img.naturalHeight || 200 });
        img.onerror = () => resolve({ w: 320, h: 200 });
        img.src = `data:${mimeType};base64,${file.base64}`;
      });

      const scale = Math.min(1, 360 / Math.max(dims.w, dims.h));
      const w = Math.max(60, Math.round(dims.w * scale));
      const h = Math.max(40, Math.round(dims.h * scale));

      commitDocMutation(
        replaceElementId ? 'Replace Image' : 'Insert Image',
        (doc) => {
          const nextAssets = {
            ...doc.assets,
            [assetId]: {
              id: assetId,
              fileName: file.fileName,
              mimeType,
              dataBase64: file.base64,
              width: dims.w,
              height: dims.h,
            },
          };
          const nextSlides = doc.slides.map((s, idx) => {
            if (idx !== activeSession.activeSlideIndex) return s;
            if (replaceElementId) {
              return {
                ...s,
                elements: s.elements.map((el) =>
                  el.id === replaceElementId && el.type === 'image'
                    ? { ...el, assetId, mimeType, naturalWidth: dims.w, naturalHeight: dims.h }
                    : el
                ),
                dirty: true,
              };
            }
            const imgEl: ImageElement = {
              id: makeId('img'),
              type: 'image',
              name: file.fileName,
              x: Math.round((doc.slideWidth - w) / 2),
              y: Math.round((doc.slideHeight - h) / 2),
              width: w,
              height: h,
              rotation: 0,
              opacity: 1,
              assetId,
              mimeType,
              naturalWidth: dims.w,
              naturalHeight: dims.h,
              crop: { top: 0, right: 0, bottom: 0, left: 0 },
              flipH: false,
              flipV: false,
              lockAspectRatio: true,
            };
            return { ...s, elements: [...s.elements, imgEl], dirty: true };
          });
          return { ...doc, assets: nextAssets, slides: nextSlides };
        }
      );
    },
    [commitDocMutation, activeSession.activeSlideIndex]
  );

  // Global keyboard shortcuts (navigation, undo/redo, nudge, clipboard, zoom)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) void handleSaveAs();
        else void handleSave();
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenFileDialog();
        return;
      }
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setViewport((vp) => zoomAtPoint(vp, stepZoomPreset(vp.zoom, 'in'), vp.viewportWidth / 2, vp.viewportHeight / 2));
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        setViewport((vp) => zoomAtPoint(vp, stepZoomPreset(vp.zoom, 'out'), vp.viewportWidth / 2, vp.viewportHeight / 2));
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        setViewport((vp) => fitSlide(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32));
        return;
      }

      if (mode === 'edit') {
        if (mod && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          updateActiveSession((sess) => ({ ...sess, selectedElementIds: activeSlide.elements.map((el) => el.id) }));
          return;
        }
        if (mod && e.key.toLowerCase() === 'c' && selectedElements.length > 0) {
          e.preventDefault();
          setElementClipboard(structuredClone(selectedElements));
          return;
        }
        if (mod && e.key.toLowerCase() === 'v' && elementClipboard.length > 0) {
          e.preventDefault();
          const pasted = elementClipboard.map((el) => cloneElementWithNewIds(el, 20));
          commitDocMutation(
            'Paste Objects',
            (doc) => ({
              ...doc,
              slides: doc.slides.map((s, idx) =>
                idx === activeSession.activeSlideIndex ? { ...s, elements: [...s.elements, ...pasted], dirty: true } : s
              ),
            }),
            pasted.map((p) => p.id)
          );
          return;
        }
        if (mod && e.key.toLowerCase() === 'd' && selectedElements.length > 0) {
          e.preventDefault();
          const dups = selectedElements.map((el) => cloneElementWithNewIds(el, 20));
          commitDocMutation(
            'Duplicate Objects',
            (doc) => ({
              ...doc,
              slides: doc.slides.map((s, idx) =>
                idx === activeSession.activeSlideIndex ? { ...s, elements: [...s.elements, ...dups], dirty: true } : s
              ),
            }),
            dups.map((p) => p.id)
          );
          return;
        }
        if (mod && e.key.toLowerCase() === 'g') {
          e.preventDefault();
          if (e.shiftKey) {
            const res = ungroupSelectedElements(activeSlide.elements, activeSession.selectedElementIds);
            if (res.ungroupedIds.length > 0) {
              commitDocMutation(
                'Ungroup',
                (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) => (i === activeSession.activeSlideIndex ? { ...s, elements: res.elements, dirty: true } : s)),
                }),
                res.ungroupedIds
              );
            }
          } else {
            const res = groupSelectedElements(activeSlide.elements, activeSession.selectedElementIds);
            if (res.groupId) {
              commitDocMutation(
                'Group Objects',
                (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) => (i === activeSession.activeSlideIndex ? { ...s, elements: res.elements, dirty: true } : s)),
                }),
                [res.groupId]
              );
            }
          }
          return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && activeSession.selectedElementIds.length > 0) {
          e.preventDefault();
          const selSet = new Set(activeSession.selectedElementIds);
          commitDocMutation(
            'Delete Objects',
            (doc) => ({
              ...doc,
              slides: doc.slides.map((s, idx) =>
                idx === activeSession.activeSlideIndex
                  ? { ...s, elements: s.elements.filter((el) => !selSet.has(el.id) || el.locked), dirty: true }
                  : s
              ),
            }),
            []
          );
          return;
        }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && activeSession.selectedElementIds.length > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          commitDocMutation('Nudge Object', (doc) => ({
            ...doc,
            slides: doc.slides.map((s, idx) =>
              idx === activeSession.activeSlideIndex
                ? {
                    ...s,
                    elements: s.elements.map((el) =>
                      activeSession.selectedElementIds.includes(el.id) && !el.locked
                        ? translateElement(el, dx, dy)
                        : el
                    ),
                    dirty: true,
                  }
                : s
            ),
          }));
          return;
        }
      } else {
        // Reading / Presenter / SmartBoard navigation keys (supports clickers too!)
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          handleSelectSlide(activeSession.activeSlideIndex + 1, 'single');
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
          e.preventDefault();
          handleSelectSlide(activeSession.activeSlideIndex - 1, 'single');
        } else if (mode === 'presenter' && e.key.toLowerCase() === 'b') {
          setPresenterState((p) => ({ ...p, outputState: p.outputState === 'black' ? 'normal' : 'black' }));
        } else if (mode === 'presenter' && e.key.toLowerCase() === 'w') {
          setPresenterState((p) => ({ ...p, outputState: p.outputState === 'white' ? 'normal' : 'white' }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    activeDoc,
    activeSlide,
    activeSession,
    selectedElements,
    elementClipboard,
    handleUndo,
    handleRedo,
    handleSave,
    handleSaveAs,
    handleOpenFileDialog,
    handleSelectSlide,
    updateActiveSession,
    commitDocMutation,
  ]);

  // Drag-and-drop presentations or images directly into SlideFlow Studio
  const handleDropOnApp = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const files = [...e.dataTransfer.files];
      for (const f of files) {
        const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
        const buf = new Uint8Array(await f.arrayBuffer());
        if (['pptx', 'pptm', 'ppsx', 'ppt', 'pdf'].includes(ext)) {
          const parsed = await loadDocumentFromBytes(buf, { fileName: f.name, extension: ext });
          setSessions((prev) => [
            ...prev,
            {
              doc: parsed,
              history: new HistoryManager(),
              activeSlideIndex: 0,
              selectedSlideIds: parsed.slides[0] ? [parsed.slides[0].id] : [],
              selectedElementIds: [],
            },
          ]);
          setActiveDocId(parsed.id);
        } else if (mode === 'edit' && ['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'].includes(ext)) {
          await handleInsertImageFile({
            filePath: '',
            fileName: f.name,
            extension: ext,
            base64: uint8ArrayToBase64(buf),
            sizeBytes: buf.byteLength,
          });
        }
      }
    },
    [mode, handleInsertImageFile]
  );

  // Export handler
  const handleExecuteExport = useCallback(
    async (opts: {
      format: 'pdf' | 'png' | 'jpeg';
      scope: 'all' | 'current' | 'selected';
      scaleFactor: number;
      includeAnnotations: boolean;
    }) => {
      const indices =
        opts.scope === 'current'
          ? [activeSession.activeSlideIndex]
          : opts.scope === 'selected'
          ? activeDoc.slides
              .map((s, idx) => (activeSession.selectedSlideIds.includes(s.id) ? idx : -1))
              .filter((i) => i >= 0)
          : activeDoc.slides.map((_, idx) => idx);

      if (opts.format === 'pdf') {
        const bytes = await exportSlidesToPdfBytes(activeDoc, {
          slideIndices: indices,
          scaleFactor: opts.scaleFactor,
          includeAnnotations: opts.includeAnnotations,
          annotationsBySlide: annotationStore.getAll(),
        });
        if (window.slideflow) {
          const out = await window.slideflow.saveFileDialog({
            defaultPath: `${activeDoc.title}.pdf`,
            base64: uint8ArrayToBase64(bytes),
            filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
          });
          if (out) showToast(`Exported PDF (${indices.length} slides)`);
        }
      } else {
        for (const idx of indices) {
          const slide = activeDoc.slides[idx];
          const bytes = await exportSlideToImageBytes(
            activeDoc,
            idx,
            opts.format,
            opts.scaleFactor,
            opts.includeAnnotations ? annotationStore.getForSlide(slide.id) : undefined
          );
          if (window.slideflow) {
            await window.slideflow.saveFileDialog({
              defaultPath: `${activeDoc.title}_slide_${idx + 1}.${opts.format === 'jpeg' ? 'jpg' : 'png'}`,
              base64: uint8ArrayToBase64(bytes),
              filters: [{ name: opts.format.toUpperCase(), extensions: [opts.format === 'jpeg' ? 'jpg' : 'png'] }],
            });
          }
        }
        showToast(`Exported ${indices.length} ${opts.format.toUpperCase()} image(s)`);
      }
    },
    [activeDoc, activeSession, annotationStore, showToast]
  );

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropOnApp}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        background: 'var(--bg-app)',
        color: 'var(--text-primary)',
        overflow: 'hidden',
      }}
    >
      <TopBar
        openDocs={sessions.map((s) => s.doc)}
        activeDoc={activeDoc}
        mode={mode}
        theme={settings.theme}
        isPresenting={presenterState.isPresenting}
        hasPendingEdits={presenterState.hasPendingEdits}
        canUndo={activeSession.history.canUndo}
        canRedo={activeSession.history.canRedo}
        undoLabel={activeSession.history.undoLabel}
        redoLabel={activeSession.history.redoLabel}
        editTool={editTool}
        gridSettings={settings.grid}
        recentFiles={settings.recentFiles}
        sampleFiles={sampleFiles}
        hasSelectedElements={selectedElements.length > 0}
        canGroup={selectedElements.length >= 2}
        canUngroup={selectedElements.some((el) => el.type === 'group')}
        canDistribute={selectedElements.length >= 3}
        onSelectDocTab={(id) => {
          setActiveDocId(id);
          const found = sessions.find((s) => s.doc.id === id);
          if (found) {
            setViewport((vp) => fitSlide(vp.viewportWidth, vp.viewportHeight, found.doc.slideWidth, found.doc.slideHeight, 32));
          }
        }}
        onCloseDocTab={(id) => {
          if (sessions.length <= 1) return;
          const remaining = sessions.filter((s) => s.doc.id !== id);
          setSessions(remaining);
          if (activeDocId === id) setActiveDocId(remaining[0].doc.id);
        }}
        onNewDeck={() => {
          const fresh = createBlankDocument(`Presentation ${sessions.length + 1}`);
          setSessions((prev) => [
            ...prev,
            {
              doc: fresh,
              history: new HistoryManager(),
              activeSlideIndex: 0,
              selectedSlideIds: [fresh.slides[0].id],
              selectedElementIds: [],
            },
          ]);
          setActiveDocId(fresh.id);
          setMode('edit');
        }}
        onOpenFile={() => void handleOpenFileDialog()}
        onOpenRecentOrSample={async (filePath) => {
          if (!window.slideflow) return;
          try {
            const res = await window.slideflow.readFileByPath(filePath);
            await openFileResult(res);
          } catch (err) {
            showToast(`Could not open file: ${err instanceof Error ? err.message : String(err)}`);
          }
        }}
        onImportSlides={async () => {
          if (!window.slideflow) return;
          const res = await window.slideflow.openPresentationDialog();
          if (!res) return;
          const imported = await loadDocumentFromBase64(res.base64, {
            fileName: res.fileName,
            extension: res.extension,
          });
          commitDocMutation('Import Slides', (doc) =>
            insertClonedSlidesFromSource(doc, imported.slides, imported, activeSession.activeSlideIndex + 1).doc
          );
          showToast(`Imported ${imported.slides.length} slide(s) from ${res.fileName}`);
        }}
        onSave={() => void handleSave()}
        onSaveAs={() => void handleSaveAs()}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onChangeMode={handleChangeMode}
        onToggleTheme={() => {
          const nextTheme: 'dark' | 'light' = settings.theme === 'dark' ? 'light' : 'dark';
          const next = { ...settings, theme: nextTheme };
          setSettings(next);
          void window.slideflow?.saveSettings(next);
        }}
        onOpenExport={() => setExportOpen(true)}
        onPrint={() => void window.slideflow?.printCurrentWindow()}
        onOpenDisplays={() => setDisplaysOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenWarnings={() => setWarningsOpen(true)}
        onSetEditTool={setEditTool}
        onAddSlideLayout={(layout: SlideLayoutKind) => {
          let insertedIdx = activeSession.activeSlideIndex + 1;
          commitDocMutation(
            'Add Slide',
            (doc) => {
              const res = addSlideAt(doc, layout, activeSession.activeSlideIndex + 1);
              insertedIdx = res.newIndex;
              return res.doc;
            },
            [],
            insertedIdx
          );
        }}
        onInsertTextBox={() => {
          const el = createTextElement(120, 140, 320, 84, 'New Text Box');
          insertElementOnActiveSlide(el, 'Insert Text Box');
          setEditTool('select');
        }}
        onInsertImage={async () => {
          if (!window.slideflow) return;
          const res = await window.slideflow.openImageDialog();
          if (res) await handleInsertImageFile(res);
          setEditTool('select');
        }}
        onInsertShape={(kind: ShapeKind) => {
          const el = createShapeElement(kind, 220, 150, 220, 140, activeDoc.theme.colors.accent1, activeDoc.theme.colors.dk2);
          insertElementOnActiveSlide(el, `Insert ${kind}`);
          setEditTool('select');
        }}
        onInsertLine={(arrow, connector) => {
          const el = createLineConnectorElement(connector ? 'connector' : 'line', 180, 220, 440, 220, {
            connectorKind: connector ? 'elbow' : 'straight',
            endArrow: arrow ? 'arrow' : 'none',
            color: activeDoc.theme.colors.dk1,
          });
          insertElementOnActiveSlide(el, connector ? 'Insert Connector' : 'Insert Line');
          setEditTool('select');
        }}
        onFormatText={(action) => {
          const selSet = new Set(activeSession.selectedElementIds);
          commitDocMutation(`Format ${action}`, (doc) => ({
            ...doc,
            slides: doc.slides.map((s, idx) =>
              idx === activeSession.activeSlideIndex
                ? {
                    ...s,
                    elements: s.elements.map((el) => {
                      if (!selSet.has(el.id)) return el;
                      if (el.type !== 'text' && !(el.type === 'shape' && el.paragraphs)) return el;
                      const paras = (el.paragraphs ?? []).map((p) => {
                        let nextP = { ...p };
                        if (action === 'left' || action === 'center' || action === 'right') {
                          nextP.align = action;
                        } else if (action === 'bullet') {
                          nextP.listType = p.listType === 'bullet' ? 'none' : 'bullet';
                        } else if (action === 'number') {
                          nextP.listType = p.listType === 'number' ? 'none' : 'number';
                        } else {
                          nextP.runs = p.runs.map((r) => {
                            if (action === 'bold') return { ...r, bold: !r.bold };
                            if (action === 'italic') return { ...r, italic: !r.italic };
                            if (action === 'underline') return { ...r, underline: !r.underline };
                            if (action === 'strike') return { ...r, strikethrough: !r.strikethrough };
                            if (action === 'incSize') return { ...r, fontSize: Math.min(200, r.fontSize + 2) };
                            if (action === 'decSize') return { ...r, fontSize: Math.max(6, r.fontSize - 2) };
                            return r;
                          });
                        }
                        return nextP;
                      });
                      return { ...el, paragraphs: paras };
                    }),
                    dirty: true,
                  }
                : s
            ),
          }));
        }}
        onArrange={(action) => {
          if (action === 'group') {
            const res = groupSelectedElements(activeSlide.elements, activeSession.selectedElementIds);
            if (res.groupId) {
              commitDocMutation(
                'Group Objects',
                (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) =>
                    i === activeSession.activeSlideIndex ? { ...s, elements: res.elements, dirty: true } : s
                  ),
                }),
                [res.groupId]
              );
            }
          } else if (action === 'ungroup') {
            const res = ungroupSelectedElements(activeSlide.elements, activeSession.selectedElementIds);
            if (res.ungroupedIds.length > 0) {
              commitDocMutation(
                'Ungroup Objects',
                (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) =>
                    i === activeSession.activeSlideIndex ? { ...s, elements: res.elements, dirty: true } : s
                  ),
                }),
                res.ungroupedIds
              );
            }
          } else if (action === 'forward' || action === 'backward' || action === 'front' || action === 'back') {
            const next = reorderElementZOrder(activeSlide.elements, activeSession.selectedElementIds, action);
            commitDocMutation(`Arrange ${action}`, (doc) => ({
              ...doc,
              slides: doc.slides.map((s, i) =>
                i === activeSession.activeSlideIndex ? { ...s, elements: next, dirty: true } : s
              ),
            }));
          } else if (action === 'lock') {
            const selSet = new Set(activeSession.selectedElementIds);
            const allLocked = selectedElements.every((e) => e.locked);
            commitDocMutation(allLocked ? 'Unlock' : 'Lock', (doc) => ({
              ...doc,
              slides: doc.slides.map((s, i) =>
                i === activeSession.activeSlideIndex
                  ? {
                      ...s,
                      elements: s.elements.map((el) => (selSet.has(el.id) ? { ...el, locked: !allLocked } : el)),
                      dirty: true,
                    }
                  : s
              ),
            }));
          } else if (action === 'distH' || action === 'distV') {
            const next = distributeElements(
              activeSlide.elements,
              activeSession.selectedElementIds,
              action === 'distH' ? 'horizontal' : 'vertical'
            );
            commitDocMutation('Distribute', (doc) => ({
              ...doc,
              slides: doc.slides.map((s, i) =>
                i === activeSession.activeSlideIndex ? { ...s, elements: next, dirty: true } : s
              ),
            }));
          } else {
            const next = alignElements(
              activeSlide.elements,
              activeSession.selectedElementIds,
              action,
              activeDoc.slideWidth,
              activeDoc.slideHeight
            );
            commitDocMutation(`Align ${action}`, (doc) => ({
              ...doc,
              slides: doc.slides.map((s, i) =>
                i === activeSession.activeSlideIndex ? { ...s, elements: next, dirty: true } : s
              ),
            }));
          }
        }}
        onUpdateGridSettings={(patch) => {
          const next = { ...settings, grid: { ...settings.grid, ...patch } };
          setSettings(next);
          void window.slideflow?.saveSettings(next);
        }}
        onSetZoomPercent={(pct) =>
          setViewport((vp) => zoomAtPoint(vp, percentToZoom(pct), vp.viewportWidth / 2, vp.viewportHeight / 2))
        }
        onFitSlide={() =>
          setViewport((vp) => fitSlide(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
        }
        onFitWidth={() =>
          setViewport((vp) => fitWidth(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
        }
        onFitHeight={() =>
          setViewport((vp) => fitHeight(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
        }
        onPreviewLiveChanges={() => setMode('presenter')}
        onApplyLiveChangesToAudience={() => {
          setLiveAudienceDoc(structuredClone(activeDoc));
          setPresenterState((prev) => ({
            ...prev,
            hasPendingEdits: false,
            totalSlides: activeDoc.slides.length,
            currentSlideIndex: Math.min(prev.currentSlideIndex, activeDoc.slides.length - 1),
          }));
          showToast('Live Audience Display updated with your latest edits.');
        }}
      />

      {/* PRESENTER MODE FULL WORKSPACE */}
      {mode === 'presenter' ? (
        <div style={{ flex: 1, minHeight: 0 }}>
          <PresenterDashboard
            doc={activeDoc}
            renderer={renderer}
            presenterState={presenterState}
            viewport={viewport}
            onViewportChange={setViewport}
            annotationsBySlide={annotationStore.getAll()}
            annotationStore={annotationStore}
            annotationSettings={annotationSettings}
            onChangeAnnotationSettings={setAnnotationSettings}
            onAnnotationsChanged={() => setAnnotationsVersion((v) => v + 1)}
            smartBoardSettings={settings.smartBoard}
            onJumpToSlide={(idx) => handleSelectSlide(idx, 'single')}
            onPrevSlide={() => handleSelectSlide(activeSession.activeSlideIndex - 1, 'single')}
            onNextSlide={() => handleSelectSlide(activeSession.activeSlideIndex + 1, 'single')}
            onStartFromBeginning={() => handleSelectSlide(0, 'single')}
            onStartFromCurrent={() => handleSelectSlide(activeSession.activeSlideIndex, 'single')}
            onToggleOutputState={(state) => setPresenterState((p) => ({ ...p, outputState: state }))}
            onTogglePointerVisible={() => setPresenterState((p) => ({ ...p, showPointer: !p.showPointer }))}
            onToggleTimerRunning={() => setPresenterState((p) => ({ ...p, timerRunning: !p.timerRunning }))}
            onResetTimers={() => setPresenterState((p) => ({ ...p, elapsedSeconds: 0, countdownSeconds: 15 * 60 }))}
            onSetCountdownMinutes={(mins) => setPresenterState((p) => ({ ...p, countdownSeconds: mins * 60 }))}
            onPointerActivity={(kind, pt) =>
              setPresenterState((p) => ({
                ...p,
                laserPoint: kind === 'laser' ? pt : null,
                spotlightPoint: kind === 'spotlight' && pt ? { ...pt, radius: annotationSettings.spotlightRadius } : null,
                magnifierPoint:
                  kind === 'magnifier' && pt
                    ? { ...pt, scale: annotationSettings.magnifierScale, radius: annotationSettings.magnifierRadius }
                    : null,
              }))
            }
            onToggleAudienceWindow={async (windowed) => {
              if (!window.slideflow) return;
              await window.slideflow.openAudienceWindow(windowed);
              setPresenterState((p) => ({ ...p, audienceConnected: true, windowedAudience: windowed }));
            }}
            onOpenDisplays={() => setDisplaysOpen(true)}
            onEndPresentation={() => void handleEndPresentation()}
          />
        </div>
      ) : (
        /* READING, SMART BOARD, OR EDIT MODE WORKSPACE */
        <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
          {mode !== 'smartboard' && (
            <LeftSidebar
              doc={activeDoc}
              otherOpenDocs={sessions.filter((s) => s.doc.id !== activeDoc.id).map((s) => s.doc)}
              mode={mode}
              renderer={renderer}
              activeSlideIndex={activeSession.activeSlideIndex}
              selectedSlideIds={activeSession.selectedSlideIds}
              annotationsBySlide={annotationStore.getAll()}
              onSelectSlide={handleSelectSlide}
              onAddSlide={(layout: SlideLayoutKind) => {
                let insertedIdx = activeSession.activeSlideIndex + 1;
                commitDocMutation(
                  'Add Slide',
                  (doc) => {
                    const res = addSlideAt(doc, layout, activeSession.activeSlideIndex + 1);
                    insertedIdx = res.newIndex;
                    return res.doc;
                  },
                  [],
                  insertedIdx
                );
              }}
              onDeleteSlides={(slideIds) => {
                commitDocMutation('Delete Slides', (doc) => deleteSlidesByIds(doc, slideIds).doc, []);
              }}
              onDuplicateSlides={(slideIds) => {
                commitDocMutation('Duplicate Slides', (doc) => duplicateSlidesByIds(doc, slideIds).doc);
              }}
              onReorderSlides={(movingIds, targetIndex) => {
                commitDocMutation('Reorder Slides', (doc) => reorderSlidesByIds(doc, movingIds, targetIndex));
              }}
              onToggleHideSlides={(slideIds, hidden) => {
                commitDocMutation(hidden ? 'Hide Slides' : 'Show Slides', (doc) => setSlideHidden(doc, slideIds, hidden));
              }}
              onCopySlides={(slideIds) => {
                const slides = activeDoc.slides.filter((s) => slideIds.includes(s.id));
                setSlideClipboard({ slides: structuredClone(slides), sourceDoc: activeDoc });
                showToast(`Copied ${slides.length} slide(s).`);
              }}
              onPasteSlides={() => {
                if (!slideClipboard) return;
                commitDocMutation('Paste Slides', (doc) =>
                  insertClonedSlidesFromSource(doc, slideClipboard.slides, slideClipboard.sourceDoc, activeSession.activeSlideIndex + 1).doc
                );
              }}
              canPasteSlides={Boolean(slideClipboard)}
              onMoveSlidesToDoc={(slideIds, targetDocId) => {
                const moving = activeDoc.slides.filter((s) => slideIds.includes(s.id));
                if (moving.length === 0) return;
                setSessions((prev) =>
                  prev.map((sess) => {
                    if (sess.doc.id === targetDocId) {
                      const nextDoc = sess.history.commitTransform(sess.doc, 'Move Slides Here', (d) =>
                        insertClonedSlidesFromSource(d, moving, activeDoc, d.slides.length).doc
                      );
                      return { ...sess, doc: nextDoc };
                    }
                    if (sess.doc.id === activeDoc.id) {
                      const nextDoc = sess.history.commitTransform(sess.doc, 'Move Slides Out', (d) =>
                        deleteSlidesByIds(d, slideIds).doc
                      );
                      return {
                        ...sess,
                        doc: nextDoc,
                        activeSlideIndex: Math.min(sess.activeSlideIndex, nextDoc.slides.length - 1),
                      };
                    }
                    return sess;
                  })
                );
                showToast(`Moved ${moving.length} slide(s) to target presentation.`);
              }}
              onImportSlidesPrompt={async () => {
                if (!window.slideflow) return;
                const res = await window.slideflow.openPresentationDialog();
                if (!res) return;
                const imported = await loadDocumentFromBase64(res.base64, {
                  fileName: res.fileName,
                  extension: res.extension,
                });
                commitDocMutation('Import Slides', (doc) =>
                  insertClonedSlidesFromSource(doc, imported.slides, imported, activeSession.activeSlideIndex + 1).doc
                );
                showToast(`Imported ${imported.slides.length} slide(s) from ${res.fileName}`);
              }}
              onCreateSection={(name, slideIds) => {
                commitDocMutation('Create Section', (doc) => createSectionAtSlide(doc, name, slideIds));
              }}
              onRenameSlide={(slideId, title) => {
                commitDocMutation('Rename Slide', (doc) => renameSlide(doc, slideId, title));
              }}
              onToggleBookmark={(slideId) => {
                updateActiveSession((sess) => {
                  const has = sess.doc.bookmarks.includes(slideId);
                  return {
                    ...sess,
                    doc: {
                      ...sess.doc,
                      bookmarks: has
                        ? sess.doc.bookmarks.filter((id) => id !== slideId)
                        : [...sess.doc.bookmarks, slideId],
                    },
                  };
                });
              }}
              onToggleFavorite={(slideId) => {
                updateActiveSession((sess) => {
                  const has = sess.doc.favorites.includes(slideId);
                  return {
                    ...sess,
                    doc: {
                      ...sess.doc,
                      favorites: has
                        ? sess.doc.favorites.filter((id) => id !== slideId)
                        : [...sess.doc.favorites, slideId],
                    },
                  };
                });
              }}
              width={236}
            />
          )}

          {/* CENTER SLIDE CANVAS */}
          <main style={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column' }}>
            <SlideCanvas
              doc={activeDoc}
              slide={activeSlide}
              mode={mode}
              renderer={renderer}
              viewport={viewport}
              onViewportChange={(nextVp) => {
                setViewport(nextVp);
                if (presenterState.isPresenting && displayPrefs.mirrorMode) {
                  setPresenterState((p) => ({
                    ...p,
                    audienceViewport: { zoom: nextVp.zoom, panX: nextVp.panX, panY: nextVp.panY },
                  }));
                }
              }}
              annotations={annotationStore.getForSlide(activeSlide.id)}
              annotationStore={annotationStore}
              annotationSettings={annotationSettings}
              onAnnotationsChanged={() => setAnnotationsVersion((v) => v + 1)}
              laserPoint={presenterState.laserPoint}
              spotlightPoint={presenterState.spotlightPoint}
              magnifierPoint={presenterState.magnifierPoint}
              onPointerActivity={(kind, pt) =>
                setPresenterState((p) => ({
                  ...p,
                  laserPoint: kind === 'laser' ? pt : null,
                  spotlightPoint: kind === 'spotlight' && pt ? { ...pt, radius: annotationSettings.spotlightRadius } : null,
                  magnifierPoint:
                    kind === 'magnifier' && pt
                      ? { ...pt, scale: annotationSettings.magnifierScale, radius: annotationSettings.magnifierRadius }
                      : null,
                }))
              }
              onNextSlide={() => handleSelectSlide(activeSession.activeSlideIndex + 1, 'single')}
              onPrevSlide={() => handleSelectSlide(activeSession.activeSlideIndex - 1, 'single')}
              onJumpToSlide={(idx) => handleSelectSlide(idx, 'single')}
              onOpenExternalUrl={(url) => void window.slideflow?.openExternalSafe(url)}
              editTool={editTool}
              selectedElementIds={activeSession.selectedElementIds}
              onSelectElements={(ids) => updateActiveSession((s) => ({ ...s, selectedElementIds: ids }))}
              onCommitElementsChange={(nextElements, label) => {
                commitDocMutation(label, (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, idx) =>
                    idx === activeSession.activeSlideIndex ? { ...s, elements: nextElements, dirty: true } : s
                  ),
                }));
              }}
              onCompleteFreeform={(points, bounds) => {
                const freeform = createShapeElement(
                  'freeform',
                  bounds.x,
                  bounds.y,
                  bounds.width,
                  bounds.height,
                  activeDoc.theme.colors.accent1,
                  activeDoc.theme.colors.dk1
                );
                freeform.customPoints = points;
                freeform.closed = true;
                insertElementOnActiveSlide(freeform, 'Draw Freeform Shape');
                setEditTool('select');
              }}
              gridSettings={settings.grid}
              smartBoardSettings={settings.smartBoard}
              onDiagnostics={setDiagnostics}
            />

            {/* Floating Annotation Toolbar in Reading / Smart Board mode */}
            {(mode === 'smartboard' || mode === 'reading') && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 14,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 25,
                }}
              >
                <AnnotationToolbar
                  settings={annotationSettings}
                  onChange={setAnnotationSettings}
                  canUndo={annotationStore.canUndo()}
                  canRedo={annotationStore.canRedo()}
                  onUndo={() => {
                    annotationStore.undo();
                    setAnnotationsVersion((v) => v + 1);
                  }}
                  onRedo={() => {
                    annotationStore.redo();
                    setAnnotationsVersion((v) => v + 1);
                  }}
                  onClearSlide={() => {
                    annotationStore.clearSlide(activeSlide.id);
                    setAnnotationsVersion((v) => v + 1);
                  }}
                  smartBoardMode={mode === 'smartboard'}
                  smartBoardSettings={settings.smartBoard}
                  onChangeSmartBoardSettings={(patch) => {
                    const next = { ...settings, smartBoard: { ...settings.smartBoard, ...patch } };
                    setSettings(next);
                    void window.slideflow?.saveSettings(next);
                  }}
                />
              </div>
            )}
          </main>

          {mode !== 'smartboard' && (
            <RightInspector
              doc={activeDoc}
              slide={activeSlide}
              mode={mode}
              selectedElements={selectedElements}
              onStartPresentation={(fromCurrent) => void handleStartPresentation(fromCurrent)}
              onUpdateSlideMeta={(patch, label) => {
                commitDocMutation(label, (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, idx) =>
                    idx === activeSession.activeSlideIndex ? { ...s, ...patch, dirty: true } : s
                  ),
                }));
              }}
              onUpdateSlideLayout={(layout) => {
                commitDocMutation('Change Slide Layout', (doc) => changeSlideLayout(doc, activeSlide.id, layout));
              }}
              onUpdateSlideBackground={(bg: SlideBackground) => {
                commitDocMutation('Change Background', (doc) =>
                  changeSlideBackground(doc, activeSession.selectedSlideIds, bg)
                );
              }}
              onChangeDimensions={(w, h) => {
                commitDocMutation('Change Slide Dimensions', (doc) => changeSlideDimensions(doc, w, h, true));
              }}
              onUpdateSelectedElements={(updater, label) => {
                const selSet = new Set(activeSession.selectedElementIds);
                commitDocMutation(label, (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, idx) =>
                    idx === activeSession.activeSlideIndex
                      ? { ...s, elements: s.elements.map((el) => (selSet.has(el.id) ? updater(el) : el)), dirty: true }
                      : s
                  ),
                }));
              }}
              onDeleteSelectedElements={() => {
                const selSet = new Set(activeSession.selectedElementIds);
                commitDocMutation(
                  'Delete Objects',
                  (doc) => ({
                    ...doc,
                    slides: doc.slides.map((s, idx) =>
                      idx === activeSession.activeSlideIndex
                        ? { ...s, elements: s.elements.filter((el) => !selSet.has(el.id) || el.locked), dirty: true }
                        : s
                    ),
                  }),
                  []
                );
              }}
              onDuplicateSelectedElements={() => {
                const dups = selectedElements.map((el) => cloneElementWithNewIds(el, 20));
                commitDocMutation(
                  'Duplicate Objects',
                  (doc) => ({
                    ...doc,
                    slides: doc.slides.map((s, idx) =>
                      idx === activeSession.activeSlideIndex ? { ...s, elements: [...s.elements, ...dups], dirty: true } : s
                    ),
                  }),
                  dups.map((d) => d.id)
                );
              }}
              onGroup={() => {
                const res = groupSelectedElements(activeSlide.elements, activeSession.selectedElementIds);
                if (res.groupId) {
                  commitDocMutation(
                    'Group Objects',
                    (doc) => ({
                      ...doc,
                      slides: doc.slides.map((s, i) =>
                        i === activeSession.activeSlideIndex ? { ...s, elements: res.elements, dirty: true } : s
                      ),
                    }),
                    [res.groupId]
                  );
                }
              }}
              onUngroup={() => {
                const res = ungroupSelectedElements(activeSlide.elements, activeSession.selectedElementIds);
                if (res.ungroupedIds.length > 0) {
                  commitDocMutation(
                    'Ungroup',
                    (doc) => ({
                      ...doc,
                      slides: doc.slides.map((s, i) =>
                        i === activeSession.activeSlideIndex ? { ...s, elements: res.elements, dirty: true } : s
                      ),
                    }),
                    res.ungroupedIds
                  );
                }
              }}
              onAlign={(alignMode: AlignMode) => {
                const next = alignElements(
                  activeSlide.elements,
                  activeSession.selectedElementIds,
                  alignMode,
                  activeDoc.slideWidth,
                  activeDoc.slideHeight
                );
                commitDocMutation(`Align ${alignMode}`, (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) =>
                    i === activeSession.activeSlideIndex ? { ...s, elements: next, dirty: true } : s
                  ),
                }));
              }}
              onDistribute={(axis) => {
                const next = distributeElements(activeSlide.elements, activeSession.selectedElementIds, axis);
                commitDocMutation(`Distribute ${axis}`, (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) =>
                    i === activeSession.activeSlideIndex ? { ...s, elements: next, dirty: true } : s
                  ),
                }));
              }}
              onReorderZ={(action) => {
                const next = reorderElementZOrder(activeSlide.elements, activeSession.selectedElementIds, action);
                commitDocMutation(`Arrange ${action}`, (doc) => ({
                  ...doc,
                  slides: doc.slides.map((s, i) =>
                    i === activeSession.activeSlideIndex ? { ...s, elements: next, dirty: true } : s
                  ),
                }));
              }}
              onReplaceImage={async (elementId) => {
                if (!window.slideflow) return;
                const res = await window.slideflow.openImageDialog();
                if (res) await handleInsertImageFile(res, elementId);
              }}
              onToggleCropMode={() => setEditTool((t) => (t === 'crop' ? 'select' : 'crop'))}
              isCropMode={editTool === 'crop'}
              onOpenWarnings={() => setWarningsOpen(true)}
              width={290}
            />
          )}
        </div>
      )}

      {mode !== 'presenter' && (
        <BottomBar
          currentSlideIndex={activeSession.activeSlideIndex}
          totalSlides={activeDoc.slides.length}
          viewport={viewport}
          diagnostics={diagnostics}
          showDiagnostics={settings.grid.showDiagnostics}
          onPrevSlide={() => handleSelectSlide(activeSession.activeSlideIndex - 1, 'single')}
          onNextSlide={() => handleSelectSlide(activeSession.activeSlideIndex + 1, 'single')}
          onJumpToSlide={(idx) => handleSelectSlide(idx, 'single')}
          onSetZoomPercent={(pct) =>
            setViewport((vp) => zoomAtPoint(vp, percentToZoom(pct), vp.viewportWidth / 2, vp.viewportHeight / 2))
          }
          onFitSlide={() =>
            setViewport((vp) => fitSlide(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
          }
          onFitWidth={() =>
            setViewport((vp) => fitWidth(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
          }
          onFitHeight={() =>
            setViewport((vp) => fitHeight(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
          }
          onActualSize={() =>
            setViewport((vp) => actualSize(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight))
          }
          onResetZoom={() =>
            setViewport((vp) => fitSlide(vp.viewportWidth, vp.viewportHeight, activeDoc.slideWidth, activeDoc.slideHeight, 32))
          }
        />
      )}

      {/* Status Toast */}
      {statusToast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 46,
            right: 20,
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            padding: '8px 14px',
            fontSize: 12,
            boxShadow: 'var(--shadow-md)',
            zIndex: 60,
          }}
        >
          {statusToast}
        </div>
      )}

      {/* Dialogs */}
      <ExportDialog
        open={exportOpen}
        doc={activeDoc}
        activeSlideIndex={activeSession.activeSlideIndex}
        selectedSlideIndices={activeDoc.slides
          .map((s, idx) => (activeSession.selectedSlideIds.includes(s.id) ? idx : -1))
          .filter((i) => i >= 0)}
        onClose={() => setExportOpen(false)}
        onExecuteExport={handleExecuteExport}
      />

      <DisplayManagerDialog
        open={displaysOpen}
        displays={displays}
        prefs={displayPrefs}
        onClose={() => setDisplaysOpen(false)}
        onUpdatePrefs={async (patch) => {
          const next = { ...displayPrefs, ...patch };
          setDisplayPrefs(next);
          if (window.slideflow) {
            await window.slideflow.setDisplayPreferences(next);
          }
        }}
      />

      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={(next) => {
          setSettings(next);
          void window.slideflow?.saveSettings(next);
        }}
      />

      <WarningsDialog open={warningsOpen} warnings={activeDoc.warnings} onClose={() => setWarningsOpen(false)} />

      <RecoveryDialog
        entries={recoveryEntries}
        onRestore={(entry) => {
          try {
            const doc = JSON.parse(entry.documentJson) as SlideFlowDocument;
            setSessions((prev) => [
              ...prev,
              {
                doc,
                history: new HistoryManager(),
                activeSlideIndex: 0,
                selectedSlideIds: doc.slides[0] ? [doc.slides[0].id] : [],
                selectedElementIds: [],
              },
            ]);
            setActiveDocId(doc.id);
            setRecoveryEntries((prev) => prev.filter((e) => e.docId !== entry.docId));
            void window.slideflow?.clearRecovery(entry.docId);
            showToast(`Recovered "${doc.title}"`);
          } catch {
            setRecoveryEntries([]);
          }
        }}
        onDiscardAll={() => {
          setRecoveryEntries([]);
          void window.slideflow?.clearAllRecoveries();
        }}
      />
    </div>
  );
};
