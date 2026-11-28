import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnnotationItem,
  AnnotationPoint,
  ImageElement,
  ShapeElement,
  SlideElement,
  SlideFlowDocument,
  SlideModel,
  TextElement,
} from '@shared/documentModel';
import type { SmartBoardSettings, EditorGridSettings } from '@shared/settings';
import { AnnotationStore, createAnnotationItem, type AnnotationToolSettings } from '@engine/annotations/annotationEngine';
import {
  computeSnapAdjustment,
  drawSelectionOverlay,
  findElementsInMarquee,
  getSelectionBounds,
  hitTestSelectionHandles,
  resizeElementWithHandle,
  translateElement,
  type HandleKind,
  type SnapGuide,
} from '@engine/editor/selectionEngine';
import { getPdfBundle } from '@engine/parser/pdfParser';
import { SlideRenderer, type RenderDiagnostics } from '@engine/renderer/slideRenderer';
import {
  fitSlide,
  panBy,
  screenToSlide,
  slideToScreen,
  zoomAtPoint,
  zoomByFactor,
  type ViewportState,
} from '@engine/zoom/zoomEngine';
import { makeId } from '@engine/document/documentFactory';

export type EditCanvasTool = 'select' | 'pan' | 'freeform' | 'crop';

interface SlideCanvasProps {
  doc: SlideFlowDocument;
  slide: SlideModel;
  mode: 'reading' | 'presenter' | 'smartboard' | 'edit' | 'audience';
  renderer: SlideRenderer;
  viewport: ViewportState;
  onViewportChange: (next: ViewportState) => void;
  annotations: AnnotationItem[];
  annotationStore?: AnnotationStore;
  annotationSettings?: AnnotationToolSettings;
  onAnnotationsChanged?: () => void;
  // Presenter pointer overlays
  laserPoint?: { x: number; y: number; active: boolean } | null;
  spotlightPoint?: { x: number; y: number; active: boolean } | null;
  magnifierPoint?: { x: number; y: number; active: boolean } | null;
  onPointerActivity?: (
    kind: 'laser' | 'spotlight' | 'magnifier',
    pt: { x: number; y: number; active: boolean } | null
  ) => void;
  // Navigation & links
  onNextSlide?: () => void;
  onPrevSlide?: () => void;
  onJumpToSlide?: (index: number) => void;
  onOpenExternalUrl?: (url: string) => void;
  // Edit mode controls
  editTool?: EditCanvasTool;
  selectedElementIds?: string[];
  onSelectElements?: (ids: string[]) => void;
  onPreviewElementsChange?: (elements: SlideElement[]) => void;
  onCommitElementsChange?: (elements: SlideElement[], label: string) => void;
  onCompleteFreeform?: (points: Array<{ x: number; y: number }>, bounds: { x: number; y: number; width: number; height: number }) => void;
  gridSettings?: EditorGridSettings;
  smartBoardSettings?: SmartBoardSettings;
  onDiagnostics?: (diag: RenderDiagnostics) => void;
  readOnly?: boolean;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; lastX: number; lastY: number }
  | { kind: 'marquee'; startX: number; startY: number; curX: number; curY: number }
  | {
      kind: 'move';
      startSlideX: number;
      startSlideY: number;
      initialElements: SlideElement[];
      moved: boolean;
    }
  | {
      kind: 'handle';
      handle: HandleKind;
      startSlideX: number;
      startSlideY: number;
      initialElements: SlideElement[];
      centerX: number;
      centerY: number;
      startAngleDeg: number;
    }
  | { kind: 'annotate'; kindName: AnnotationItem['kind']; points: AnnotationPoint[] }
  | { kind: 'freeformDraw'; points: Array<{ x: number; y: number }> }
  | { kind: 'touchSwipe'; startX: number; startY: number; pointerId: number };

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  doc,
  slide,
  mode,
  renderer,
  viewport,
  onViewportChange,
  annotations,
  annotationStore,
  annotationSettings,
  onAnnotationsChanged,
  laserPoint,
  spotlightPoint,
  magnifierPoint,
  onPointerActivity,
  onNextSlide,
  onPrevSlide,
  onJumpToSlide,
  onOpenExternalUrl,
  editTool = 'select',
  selectedElementIds = [],
  onSelectElements,
  onPreviewElementsChange,
  onCommitElementsChange,
  onCompleteFreeform,
  gridSettings,
  smartBoardSettings,
  onDiagnostics,
  readOnly = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [spacePressed, setSpacePressed] = useState(false);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [livePreviewElements, setLivePreviewElements] = useState<SlideElement[] | null>(null);
  const [liveAnnotation, setLiveAnnotation] = useState<AnnotationItem | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [freeformPts, setFreeformPts] = useState<Array<{ x: number; y: number }>>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingTextValue, setEditingTextValue] = useState('');
  const [textAnnotationPrompt, setTextAnnotationPrompt] = useState<{
    slidePt: AnnotationPoint;
    screenPt: { x: number; y: number };
    value: string;
  } | null>(null);
  const [assetTick, setAssetTick] = useState(0);

  const dragRef = useRef<DragMode>({ kind: 'none' });
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);

  const activeElements = livePreviewElements ?? slide.elements;
  const selectedElements = useMemo(
    () => activeElements.filter((e) => selectedElementIds.includes(e.id)),
    [activeElements, selectedElementIds]
  );
  const selectionBounds = useMemo(() => getSelectionBounds(selectedElements), [selectedElements]);

  // Subscribe to progressive image decoding readiness
  useEffect(() => {
    return renderer.imageCache.subscribeReady(() => {
      setAssetTick((t) => t + 1);
    });
  }, [renderer]);

  // Track viewport container resizing smoothly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.round(entry.contentRect.width));
        const h = Math.max(100, Math.round(entry.contentRect.height));
        if (w !== viewport.viewportWidth || h !== viewport.viewportHeight) {
          if (mode === 'audience') {
            onViewportChange(fitSlide(w, h, doc.slideWidth, doc.slideHeight, 0));
          } else {
            onViewportChange({
              ...viewport,
              viewportWidth: w,
              viewportHeight: h,
            });
          }
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc.slideWidth, doc.slideHeight, mode, viewport, onViewportChange]);

  // Spacebar panning support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Reset inline editing when switching slides
  useEffect(() => {
    setEditingTextId(null);
    setLivePreviewElements(null);
    setGuides([]);
    setMarqueeBox(null);
  }, [slide.id]);

  // Main vector + PDF + selection rendering loop
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    const pdfCanvas = pdfCanvasRef.current;
    if (!canvas || !overlayCanvas) return;

    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(1, viewport.viewportWidth);
    const h = Math.max(1, viewport.viewportHeight);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    if (overlayCanvas.width !== targetW || overlayCanvas.height !== targetH) {
      overlayCanvas.width = targetW;
      overlayCanvas.height = targetH;
    }

    const pdfBundle = doc.sourceFormat === 'pdf' ? getPdfBundle(doc.id) : undefined;
    const hasPdfBackdrop = Boolean(pdfBundle && slide.pdfPageIndex);

    if (pdfCanvas) {
      if (pdfCanvas.width !== targetW || pdfCanvas.height !== targetH) {
        pdfCanvas.width = targetW;
        pdfCanvas.height = targetH;
      }
      const pctx = pdfCanvas.getContext('2d');
      if (pctx) {
        pctx.setTransform(1, 0, 0, 1, 0, 0);
        pctx.clearRect(0, 0, targetW, targetH);
        if (hasPdfBackdrop && pdfBundle && slide.pdfPageIndex) {
          void pdfBundle.renderPageViewport(
            slide.pdfPageIndex - 1,
            pctx,
            viewport.zoom,
            viewport.panX,
            viewport.panY,
            dpr
          );
        }
      }
    }

    const ctx = canvas.getContext('2d');
    if (ctx) {
      const renderSlide: SlideModel = livePreviewElements
        ? { ...slide, elements: livePreviewElements }
        : slide;
      const allAnnotations = liveAnnotation ? [...annotations, liveAnnotation] : annotations;

      const diag = renderer.renderSlideToCanvas(
        ctx,
        doc,
        renderSlide,
        viewport,
        dpr,
        {
          laserPoint,
          spotlightPoint: spotlightPoint
            ? {
                ...spotlightPoint,
                radius: annotationSettings?.spotlightRadius ?? 96,
              }
            : null,
          magnifierPoint: magnifierPoint
            ? {
                ...magnifierPoint,
                scale: annotationSettings?.magnifierScale ?? 2.5,
                radius: annotationSettings?.magnifierRadius ?? 88,
              }
            : null,
          showGrid: mode === 'edit' && gridSettings?.showGrid,
          gridSizePt: gridSettings?.gridSizePt ?? 12,
          editingElementId: editingTextId,
          skipBaseBackdrop: hasPdfBackdrop,
        },
        allAnnotations
      );
      onDiagnostics?.(diag);
    }

    const octx = overlayCanvas.getContext('2d');
    if (octx) {
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, targetW, targetH);
      if (mode === 'edit' && !readOnly) {
        drawSelectionOverlay(octx, selectedElements, viewport, dpr, guides, marqueeBox);

        // Freeform live polyline preview
        if (freeformPts.length > 0) {
          octx.save();
          octx.setTransform(dpr, 0, 0, dpr, 0, 0);
          octx.strokeStyle = '#3B82F6';
          octx.lineWidth = 2;
          octx.beginPath();
          freeformPts.forEach((p, idx) => {
            const sp = slideToScreen(viewport, p.x, p.y);
            if (idx === 0) octx.moveTo(sp.x, sp.y);
            else octx.lineTo(sp.x, sp.y);
          });
          octx.stroke();
          octx.restore();
        }
      }
    }
  }, [
    doc,
    slide,
    viewport,
    renderer,
    mode,
    readOnly,
    annotations,
    liveAnnotation,
    livePreviewElements,
    selectedElements,
    guides,
    marqueeBox,
    freeformPts,
    laserPoint,
    spotlightPoint,
    magnifierPoint,
    annotationSettings,
    gridSettings,
    editingTextId,
    assetTick,
    onDiagnostics,
  ]);

  const getLocalScreenCoords = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (mode === 'audience') return;
      e.preventDefault();
      const pt = getLocalScreenCoords(e.clientX, e.clientY);

      if (e.ctrlKey || e.metaKey || (!e.shiftKey && Math.abs(e.deltaX) < 1)) {
        // Trackpad pinch (ctrlKey) or vertical mouse wheel zoom centered at cursor!
        const intensity = e.ctrlKey ? 0.012 : 0.0022;
        const factor = Math.exp(-e.deltaY * intensity);
        onViewportChange(zoomByFactor(viewport, factor, pt.x, pt.y));
      } else {
        // Horizontal or Shift+Wheel smooth panning
        onViewportChange(panBy(viewport, -e.deltaX - (e.shiftKey ? e.deltaY : 0), e.shiftKey ? 0 : -e.deltaY));
      }
    },
    [mode, getLocalScreenCoords, onViewportChange, viewport]
  );

  const commitInlineTextEdit = useCallback(() => {
    if (!editingTextId) return;
    const target = slide.elements.find((e) => e.id === editingTextId);
    if (target && (target.type === 'text' || target.type === 'shape')) {
      const lines = editingTextValue.split('\n');
      const templatePara =
        target.type === 'text'
          ? target.paragraphs[0]
          : target.paragraphs?.[0] ?? {
              id: makeId('p'),
              align: 'center' as const,
              listType: 'none' as const,
              level: 0,
              lineSpacing: 1.2,
              spaceBefore: 0,
              spaceAfter: 4,
              runs: [
                {
                  id: makeId('r'),
                  text: '',
                  fontFamily: 'Inter',
                  fontSize: 18,
                  color: '#0F172A',
                },
              ],
            };
      const baseRun = templatePara.runs[0] ?? {
        id: makeId('r'),
        text: '',
        fontFamily: 'Inter',
        fontSize: 18,
        color: '#0F172A',
      };
      const nextParagraphs = lines.map((ln, idx) => {
        const existingP =
          target.type === 'text' ? target.paragraphs[idx] : target.paragraphs?.[idx];
        return {
          ...(existingP ?? templatePara),
          id: existingP?.id ?? makeId('p'),
          runs: [
            {
              ...(existingP?.runs[0] ?? baseRun),
              id: existingP?.runs[0]?.id ?? makeId('r'),
              text: ln,
            },
          ],
        };
      });

      const nextElements = slide.elements.map((el) =>
        el.id === editingTextId ? { ...el, paragraphs: nextParagraphs } : el
      );
      onCommitElementsChange?.(nextElements, 'Edit Text');
    }
    setEditingTextId(null);
  }, [editingTextId, editingTextValue, slide.elements, onCommitElementsChange]);

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (mode === 'audience') return;
      const screen = getLocalScreenCoords(e.clientX, e.clientY);
      const slidePt = screenToSlide(viewport, screen.x, screen.y);

      if (mode === 'edit' && !readOnly) {
        const hit = renderer.hitTestElementAtPoint(slide, slidePt.x, slidePt.y);
        if (hit && !hit.locked && (hit.type === 'text' || hit.type === 'shape')) {
          const textVal =
            hit.type === 'text'
              ? hit.paragraphs.map((p) => p.runs.map((r) => r.text).join('')).join('\n')
              : (hit.paragraphs ?? []).map((p) => p.runs.map((r) => r.text).join('')).join('\n');
          setEditingTextId(hit.id);
          setEditingTextValue(textVal);
          onSelectElements?.([hit.id]);
          return;
        }
      }

      // Double-click zoom toggle between fitSlide and 200% cursor-centered
      if (Math.abs(viewport.zoom - 2.0) < 0.15) {
        onViewportChange(
          fitSlide(viewport.viewportWidth, viewport.viewportHeight, doc.slideWidth, doc.slideHeight, 32)
        );
      } else {
        onViewportChange(zoomAtPoint(viewport, 2.0, screen.x, screen.y));
      }
    },
    [mode, readOnly, getLocalScreenCoords, viewport, renderer, slide, onSelectElements, onViewportChange, doc.slideWidth, doc.slideHeight]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (mode === 'audience') return;
      const screen = getLocalScreenCoords(e.clientX, e.clientY);
      const slidePt = screenToSlide(viewport, screen.x, screen.y);

      // Track multi-touch pinch gestures
      if (e.pointerType === 'touch') {
        if (smartBoardSettings?.touchLock && annotationSettings?.tool === 'none') {
          return;
        }
        activeTouchesRef.current.set(e.pointerId, screen);
        if (activeTouchesRef.current.size === 2 && (smartBoardSettings?.twoFingerPinchZoom ?? true)) {
          const pts = [...activeTouchesRef.current.values()];
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          pinchStartRef.current = { dist: Math.max(1, dist), midX, midY };
          dragRef.current = { kind: 'none' };
          return;
        }
      }

      if (editingTextId) {
        commitInlineTextEdit();
      }

      // Middle click or Space+Left click or explicit Pan tool
      if (e.button === 1 || (e.button === 0 && (spacePressed || (mode === 'edit' && editTool === 'pan')))) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { kind: 'pan', lastX: screen.x, lastY: screen.y };
        return;
      }

      // Active Annotation / Pointer Tools (Reading / Presenter / SmartBoard)
      const tool = annotationSettings?.tool ?? 'none';
      if (mode !== 'edit' && tool !== 'none') {
        e.currentTarget.setPointerCapture(e.pointerId);
        if (tool === 'laser' || tool === 'spotlight' || tool === 'magnifier') {
          onPointerActivity?.(tool, { x: slidePt.x, y: slidePt.y, active: true });
          return;
        }
        if (tool === 'eraser') {
          if (annotationStore?.eraseAtPoint(slide.id, slidePt, 16 / viewport.zoom)) {
            onAnnotationsChanged?.();
          }
          dragRef.current = { kind: 'annotate', kindName: 'pen', points: [] }; // track continuous erase
          return;
        }
        if (tool === 'text') {
          setTextAnnotationPrompt({ slidePt, screenPt: screen, value: '' });
          return;
        }
        const pressure = smartBoardSettings?.stylusPressureEnabled ? e.pressure || 0.5 : 0.5;
        const annKind = tool as AnnotationItem['kind'];
        const pts: AnnotationPoint[] = [{ x: slidePt.x, y: slidePt.y, pressure }];
        dragRef.current = { kind: 'annotate', kindName: annKind, points: pts };
        if (annotationSettings) {
          setLiveAnnotation(createAnnotationItem(slide.id, annKind, annotationSettings, pts));
        }
        return;
      }

      // Smart Board single-finger navigation when no annotation tool is selected
      if (mode === 'smartboard' && e.pointerType === 'touch' && tool === 'none') {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { kind: 'touchSwipe', startX: screen.x, startY: screen.y, pointerId: e.pointerId };
        return;
      }

      // Reading/Presenter hyperlink click
      if ((mode === 'reading' || mode === 'presenter') && e.button === 0) {
        const linkHit = renderer.hitTestHyperlink(slide, slidePt.x, slidePt.y);
        if (linkHit) {
          if (linkHit.hyperlink.type === 'slide') {
            const m = linkHit.hyperlink.target.match(/slide(\d+)\.xml/i);
            const idx = m ? Math.max(0, parseInt(m[1], 10) - 1) : 0;
            onJumpToSlide?.(idx);
          } else {
            onOpenExternalUrl?.(linkHit.hyperlink.target);
          }
          return;
        }
      }

      // Edit Mode Interactions
      if (mode === 'edit' && !readOnly && e.button === 0) {
        if (editTool === 'freeform') {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { kind: 'freeformDraw', points: [{ x: slidePt.x, y: slidePt.y }] };
          setFreeformPts([{ x: slidePt.x, y: slidePt.y }]);
          return;
        }

        // 1. Check selection handles first (zoom-invariant!)
        const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
        const hitHandle = hitTestSelectionHandles(selectedElements, slidePt.x, slidePt.y, viewport, isTouch);
        if (hitHandle && selectionBounds && !selectedElements.some((el) => el.locked)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          const cx = selectionBounds.x + selectionBounds.width / 2;
          const cy = selectionBounds.y + selectionBounds.height / 2;
          const startAngleDeg = (Math.atan2(slidePt.y - cy, slidePt.x - cx) * 180) / Math.PI;
          dragRef.current = {
            kind: 'handle',
            handle: hitHandle,
            startSlideX: slidePt.x,
            startSlideY: slidePt.y,
            initialElements: structuredClone(slide.elements),
            centerX: cx,
            centerY: cy,
            startAngleDeg,
          };
          return;
        }

        // 2. Check element hit
        const hitEl = renderer.hitTestElementAtPoint(slide, slidePt.x, slidePt.y);
        if (hitEl) {
          e.currentTarget.setPointerCapture(e.pointerId);
          let nextSel = selectedElementIds;
          if (e.shiftKey) {
            nextSel = selectedElementIds.includes(hitEl.id)
              ? selectedElementIds.filter((id) => id !== hitEl.id)
              : [...selectedElementIds, hitEl.id];
            onSelectElements?.(nextSel);
          } else if (!selectedElementIds.includes(hitEl.id)) {
            nextSel = [hitEl.id];
            onSelectElements?.(nextSel);
          }

          if (!hitEl.locked) {
            dragRef.current = {
              kind: 'move',
              startSlideX: slidePt.x,
              startSlideY: slidePt.y,
              initialElements: structuredClone(slide.elements),
              moved: false,
            };
          }
          return;
        }

        // 3. Empty canvas click -> Marquee box selection
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!e.shiftKey) onSelectElements?.([]);
        dragRef.current = {
          kind: 'marquee',
          startX: slidePt.x,
          startY: slidePt.y,
          curX: slidePt.x,
          curY: slidePt.y,
        };
        setMarqueeBox({ x1: slidePt.x, y1: slidePt.y, x2: slidePt.x, y2: slidePt.y });
      }
    },
    [
      mode,
      readOnly,
      getLocalScreenCoords,
      viewport,
      smartBoardSettings,
      annotationSettings,
      editingTextId,
      commitInlineTextEdit,
      spacePressed,
      editTool,
      onPointerActivity,
      annotationStore,
      slide,
      onAnnotationsChanged,
      renderer,
      onJumpToSlide,
      onOpenExternalUrl,
      selectedElements,
      selectionBounds,
      selectedElementIds,
      onSelectElements,
    ]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (mode === 'audience') return;
      const screen = getLocalScreenCoords(e.clientX, e.clientY);
      const slidePt = screenToSlide(viewport, screen.x, screen.y);

      // Two-finger pinch zoom & simultaneous pan
      if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.set(e.pointerId, screen);
        if (activeTouchesRef.current.size === 2 && pinchStartRef.current) {
          const pts = [...activeTouchesRef.current.values()];
          const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          const ratio = dist / pinchStartRef.current.dist;
          const panDx = midX - pinchStartRef.current.midX;
          const panDy = midY - pinchStartRef.current.midY;
          const panned = panBy(viewport, panDx, panDy);
          onViewportChange(zoomByFactor(panned, ratio, midX, midY));
          pinchStartRef.current = { dist, midX, midY };
          return;
        }
      }

      const tool = annotationSettings?.tool ?? 'none';
      if (mode !== 'edit' && (tool === 'laser' || tool === 'spotlight' || tool === 'magnifier')) {
        onPointerActivity?.(tool, { x: slidePt.x, y: slidePt.y, active: e.buttons > 0 || tool === 'laser' });
        if (e.buttons === 0) return;
      }

      const d = dragRef.current;
      if (d.kind === 'none') return;

      if (d.kind === 'pan') {
        const dx = screen.x - d.lastX;
        const dy = screen.y - d.lastY;
        d.lastX = screen.x;
        d.lastY = screen.y;
        onViewportChange(panBy(viewport, dx, dy));
        return;
      }

      if (d.kind === 'annotate') {
        if (tool === 'eraser') {
          if (annotationStore?.eraseAtPoint(slide.id, slidePt, 16 / viewport.zoom)) {
            onAnnotationsChanged?.();
          }
          return;
        }
        const pressure = smartBoardSettings?.stylusPressureEnabled ? e.pressure || 0.5 : 0.5;
        if (d.kindName === 'pen' || d.kindName === 'highlighter') {
          d.points.push({ x: slidePt.x, y: slidePt.y, pressure });
        } else {
          d.points = [d.points[0], { x: slidePt.x, y: slidePt.y, pressure }];
        }
        if (annotationSettings) {
          setLiveAnnotation(createAnnotationItem(slide.id, d.kindName, annotationSettings, [...d.points]));
        }
        return;
      }

      if (d.kind === 'freeformDraw') {
        const last = d.points[d.points.length - 1];
        if (!last || Math.hypot(slidePt.x - last.x, slidePt.y - last.y) > 4 / viewport.zoom) {
          d.points.push({ x: slidePt.x, y: slidePt.y });
          setFreeformPts([...d.points]);
        }
        return;
      }

      if (d.kind === 'marquee') {
        d.curX = slidePt.x;
        d.curY = slidePt.y;
        setMarqueeBox({ x1: d.startX, y1: d.startY, x2: slidePt.x, y2: slidePt.y });
        return;
      }

      if (d.kind === 'move') {
        const rawDx = slidePt.x - d.startSlideX;
        const rawDy = slidePt.y - d.startSlideY;
        if (Math.hypot(rawDx, rawDy) > 0.5) d.moved = true;

        const initSelected = d.initialElements.filter((el) => selectedElementIds.includes(el.id));
        const initSiblings = d.initialElements.filter((el) => !selectedElementIds.includes(el.id));
        const initBounds = getSelectionBounds(initSelected);

        let snapDx = rawDx;
        let snapDy = rawDy;
        let nextGuides: SnapGuide[] = [];

        if (initBounds) {
          const movedBounds = {
            x: initBounds.x + rawDx,
            y: initBounds.y + rawDy,
            width: initBounds.width,
            height: initBounds.height,
          };
          const snap = computeSnapAdjustment(movedBounds, initSiblings, {
            snapToGrid: gridSettings?.snapToGrid ?? true,
            snapToObjects: gridSettings?.snapToObjects ?? true,
            showSmartGuides: gridSettings?.showSmartGuides ?? true,
            gridSizePt: gridSettings?.gridSizePt ?? 12,
            slideWidth: doc.slideWidth,
            slideHeight: doc.slideHeight,
            zoom: viewport.zoom,
          });
          snapDx += snap.dx;
          snapDy += snap.dy;
          nextGuides = snap.guides;
        }

        setGuides(nextGuides);
        const nextElements = d.initialElements.map((el) =>
          selectedElementIds.includes(el.id) && !el.locked ? translateElement(el, snapDx, snapDy) : el
        );
        setLivePreviewElements(nextElements);
        onPreviewElementsChange?.(nextElements);
        return;
      }

      if (d.kind === 'handle') {
        const dx = slidePt.x - d.startSlideX;
        const dy = slidePt.y - d.startSlideY;

        if (d.handle === 'rotate') {
          const curAngle = (Math.atan2(slidePt.y - d.centerY, slidePt.x - d.centerX) * 180) / Math.PI;
          let deltaRot = curAngle - d.startAngleDeg;
          const nextElements = d.initialElements.map((el) => {
            if (!selectedElementIds.includes(el.id) || el.locked) return el;
            let rot = (((el.rotation ?? 0) + deltaRot) % 360 + 360) % 360;
            if (e.shiftKey) rot = Math.round(rot / 15) * 15;
            return { ...el, rotation: Math.round(rot * 10) / 10 };
          });
          setLivePreviewElements(nextElements);
          onPreviewElementsChange?.(nextElements);
          return;
        }

        const nextElements = d.initialElements.map((el) => {
          if (!selectedElementIds.includes(el.id) || el.locked) return el;
          return resizeElementWithHandle(el, d.handle, dx, dy, e.shiftKey);
        });
        setLivePreviewElements(nextElements);
        onPreviewElementsChange?.(nextElements);
      }
    },
    [
      mode,
      getLocalScreenCoords,
      viewport,
      onViewportChange,
      annotationSettings,
      onPointerActivity,
      annotationStore,
      slide.id,
      onAnnotationsChanged,
      smartBoardSettings,
      selectedElementIds,
      gridSettings,
      doc.slideWidth,
      doc.slideHeight,
      onPreviewElementsChange,
    ]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      activeTouchesRef.current.delete(e.pointerId);
      if (activeTouchesRef.current.size < 2) pinchStartRef.current = null;

      const d = dragRef.current;
      dragRef.current = { kind: 'none' };

      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }

      if (d.kind === 'annotate') {
        if (d.points.length > 0 && annotationStore && annotationSettings) {
          const item = createAnnotationItem(slide.id, d.kindName, annotationSettings, d.points);
          annotationStore.addItem(item);
          onAnnotationsChanged?.();
        }
        setLiveAnnotation(null);
        return;
      }

      if (d.kind === 'touchSwipe') {
        const screen = getLocalScreenCoords(e.clientX, e.clientY);
        const dx = screen.x - d.startX;
        const dy = screen.y - d.startY;
        const sens = smartBoardSettings?.touchSensitivity ?? 1.0;
        const threshold = 52 / sens;
        if (smartBoardSettings?.swipeNavigation && Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) onNextSlide?.();
          else onPrevSlide?.();
        } else if (smartBoardSettings?.tapToAdvance && Math.hypot(dx, dy) < 14) {
          onNextSlide?.();
        }
        return;
      }

      if (d.kind === 'freeformDraw') {
        const pts = d.points;
        setFreeformPts([]);
        if (pts.length >= 2) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const p of pts) {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
          }
          const w = Math.max(12, maxX - minX);
          const h = Math.max(12, maxY - minY);
          const normalized = pts.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));
          onCompleteFreeform?.(normalized, { x: minX, y: minY, width: w, height: h });
        }
        return;
      }

      if (d.kind === 'marquee') {
        const box = marqueeBox;
        setMarqueeBox(null);
        if (box && Math.hypot(box.x2 - box.x1, box.y2 - box.y1) > 4) {
          const matched = findElementsInMarquee(slide, box.x1, box.y1, box.x2, box.y2).map((el) => el.id);
          onSelectElements?.(matched);
        }
        return;
      }

      if (d.kind === 'move' || d.kind === 'handle') {
        setGuides([]);
        if (livePreviewElements) {
          const finalElements = livePreviewElements;
          setLivePreviewElements(null);
          if (d.kind === 'handle' || (d.kind === 'move' && d.moved)) {
            const label =
              d.kind === 'move'
                ? 'Move Object'
                : d.handle === 'rotate'
                ? 'Rotate Object'
                : 'Resize Object';
            onCommitElementsChange?.(finalElements, label);
          }
        }
      }
    },
    [
      annotationStore,
      annotationSettings,
      slide,
      onAnnotationsChanged,
      getLocalScreenCoords,
      smartBoardSettings,
      onNextSlide,
      onPrevSlide,
      onCompleteFreeform,
      marqueeBox,
      onSelectElements,
      livePreviewElements,
      onCommitElementsChange,
    ]
  );

  // Inline text box screen geometry for double-click editing
  const editingElement = useMemo(
    () => (editingTextId ? slide.elements.find((e) => e.id === editingTextId) : undefined),
    [editingTextId, slide.elements]
  );
  const editingScreenPos = useMemo(() => {
    if (!editingElement) return null;
    return slideToScreen(viewport, editingElement.x, editingElement.y);
  }, [editingElement, viewport]);

  const activeImageForCrop =
    mode === 'edit' &&
    editTool === 'crop' &&
    selectedElements.length === 1 &&
    selectedElements[0].type === 'image'
      ? (selectedElements[0] as ImageElement)
      : null;

  return (
    <div
      ref={containerRef}
      className="sf-canvas-surface"
      onWheel={handleWheel}
      onDoubleClick={handleDoubleClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        if (annotationSettings?.tool === 'laser' || annotationSettings?.tool === 'spotlight' || annotationSettings?.tool === 'magnifier') {
          onPointerActivity?.(annotationSettings.tool, null);
        }
      }}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: mode === 'audience' ? '#000000' : 'var(--bg-canvas)',
        cursor: spacePressed || editTool === 'pan' ? 'grab' : editTool === 'freeform' ? 'crosshair' : 'default',
      }}
    >
      <canvas
        ref={pdfCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      />
      <canvas
        ref={mainCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      />
      <canvas
        ref={overlayCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      />

      {/* Coordinate & Dimension Live HUD in Edit Mode */}
      {mode === 'edit' && selectionBounds && !readOnly && (
        <div
          style={{
            position: 'absolute',
            left: Math.max(8, Math.min(viewport.viewportWidth - 260, slideToScreen(viewport, selectionBounds.x, selectionBounds.y).x)),
            top: Math.max(8, slideToScreen(viewport, selectionBounds.x, selectionBounds.y).y - 34),
            background: 'rgba(15, 23, 42, 0.9)',
            color: '#F8FAFC',
            border: '1px solid rgba(59, 130, 246, 0.5)',
            borderRadius: 6,
            padding: '3px 8px',
            fontSize: 11,
            fontFamily: 'var(--font-mono)',
            pointerEvents: 'none',
            display: 'flex',
            gap: 10,
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <span>X:{Math.round(selectionBounds.x)}</span>
          <span>Y:{Math.round(selectionBounds.y)}</span>
          <span>W:{Math.round(selectionBounds.width)}</span>
          <span>H:{Math.round(selectionBounds.height)}</span>
          {selectionBounds.rotation !== 0 && <span>{Math.round(selectionBounds.rotation)}°</span>}
        </div>
      )}

      {/* Interactive Crop Helper Bar when Crop Tool is active */}
      {activeImageForCrop && !readOnly && (
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            boxShadow: 'var(--shadow-md)',
            zIndex: 20,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span style={{ fontSize: 12, fontWeight: 600 }}>Crop Image:</span>
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
            <label key={side} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
              <span style={{ textTransform: 'capitalize', color: 'var(--text-muted)' }}>{side[0].toUpperCase()}</span>
              <input
                type="range"
                min={0}
                max={40}
                value={Math.round((activeImageForCrop.crop?.[side] ?? 0) * 100)}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  const next = slide.elements.map((el) =>
                    el.id === activeImageForCrop.id && el.type === 'image'
                      ? { ...el, crop: { ...el.crop, [side]: val } }
                      : el
                  );
                  onCommitElementsChange?.(next, 'Crop Image');
                }}
                style={{ width: 64 }}
              />
            </label>
          ))}
        </div>
      )}

      {/* Inline Rich Text Editor Overlay (Zoom-synced without large DOM scaling) */}
      {editingElement && editingScreenPos && (
        <textarea
          autoFocus
          value={editingTextValue}
          onChange={(e) => setEditingTextValue(e.target.value)}
          onBlur={commitInlineTextEdit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              commitInlineTextEdit();
            }
          }}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: editingScreenPos.x,
            top: editingScreenPos.y,
            width: Math.max(80, editingElement.width * viewport.zoom),
            height: Math.max(36, editingElement.height * viewport.zoom),
            padding: `${6 * viewport.zoom}px ${8 * viewport.zoom}px`,
            fontSize: `${
              ((editingElement.type === 'text'
                ? editingElement.paragraphs[0]?.runs[0]?.fontSize
                : (editingElement as ShapeElement).paragraphs?.[0]?.runs[0]?.fontSize) ?? 18) *
              viewport.zoom
            }px`,
            lineHeight: 1.2,
            color:
              (editingElement.type === 'text'
                ? editingElement.paragraphs[0]?.runs[0]?.color
                : '#0F172A') ?? '#0F172A',
            background: 'rgba(255, 255, 255, 0.94)',
            border: '2px solid #3B82F6',
            borderRadius: 4,
            resize: 'none',
            outline: 'none',
            zIndex: 30,
          }}
        />
      )}

      {/* Text Annotation Popover */}
      {textAnnotationPrompt && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: Math.min(viewport.viewportWidth - 220, textAnnotationPrompt.screenPt.x),
            top: Math.min(viewport.viewportHeight - 90, textAnnotationPrompt.screenPt.y),
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            padding: 8,
            display: 'flex',
            gap: 6,
            boxShadow: 'var(--shadow-md)',
            zIndex: 40,
          }}
        >
          <input
            autoFocus
            className="sf-input"
            placeholder="Annotation text…"
            value={textAnnotationPrompt.value}
            onChange={(e) =>
              setTextAnnotationPrompt({ ...textAnnotationPrompt, value: e.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && textAnnotationPrompt.value.trim() && annotationStore && annotationSettings) {
                annotationStore.addItem(
                  createAnnotationItem(
                    slide.id,
                    'text',
                    annotationSettings,
                    [textAnnotationPrompt.slidePt],
                    textAnnotationPrompt.value.trim()
                  )
                );
                onAnnotationsChanged?.();
                setTextAnnotationPrompt(null);
              } else if (e.key === 'Escape') {
                setTextAnnotationPrompt(null);
              }
            }}
          />
          <button
            type="button"
            className="sf-btn sf-btn-primary"
            onClick={() => {
              if (textAnnotationPrompt.value.trim() && annotationStore && annotationSettings) {
                annotationStore.addItem(
                  createAnnotationItem(
                    slide.id,
                    'text',
                    annotationSettings,
                    [textAnnotationPrompt.slidePt],
                    textAnnotationPrompt.value.trim()
                  )
                );
                onAnnotationsChanged?.();
              }
              setTextAnnotationPrompt(null);
            }}
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
};
