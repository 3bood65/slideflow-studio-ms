import {
  createDefaultTheme,
  type SlideFlowDocument,
  type SlideModel,
  type TextElement,
} from '@shared/documentModel';
import { createTextElement, makeId } from '@engine/document/documentFactory';

export interface PdfRuntimePage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  renderViewportSlice: (
    ctx: CanvasRenderingContext2D,
    viewportZoom: number,
    panX: number,
    panY: number,
    dpr: number,
    canvasWidthCss: number,
    canvasHeightCss: number
  ) => Promise<void>;
}

export interface ParsedPdfBundle {
  document: SlideFlowDocument;
  renderPageToCanvas: (
    pageIndex: number,
    canvas: HTMLCanvasElement,
    scale: number
  ) => Promise<void>;
  renderPageViewport: (
    pageIndex: number,
    ctx: CanvasRenderingContext2D,
    zoom: number,
    panX: number,
    panY: number,
    dpr: number
  ) => Promise<void>;
}

const pdfRuntimeRegistry = new Map<string, ParsedPdfBundle>();

export function getPdfBundle(docId: string): ParsedPdfBundle | undefined {
  return pdfRuntimeRegistry.get(docId);
}

export async function parsePdfBuffer(
  bytes: Uint8Array,
  options?: { filePath?: string; fileName?: string }
): Promise<SlideFlowDocument> {
  const pdfjs = await import('pdfjs-dist');
  // In Vite/Electron browser context, point worker to bundled worker URL if not set
  if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  }

  const loadingTask = pdfjs.getDocument({ data: bytes.slice(), useWorkerFetch: false, isEvalSupported: false });
  const pdfDoc = await loadingTask.promise;

  const slides: SlideModel[] = [];
  let slideWidth = 960;
  let slideHeight = 540;

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const vp = page.getViewport({ scale: 1.0 });
    if (p === 1) {
      slideWidth = Math.round(vp.width);
      slideHeight = Math.round(vp.height);
    }

    let extractedText = '';
    try {
      const txtContent = await page.getTextContent();
      extractedText = txtContent.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .trim();
    } catch {
      extractedText = '';
    }

    // Store extracted PDF text transparently as searchable metadata text box (hidden visually when PDF canvas layer renders)
    const searchEl: TextElement = {
      ...createTextElement(24, 24, vp.width - 48, vp.height - 48, extractedText, {
        fontSize: 12,
        color: '#0F172A',
      }),
      hidden: true,
      name: 'PDF Searchable Text',
    };

    slides.push({
      id: makeId('slide'),
      index: p - 1,
      title: `Page ${p}`,
      layout: 'blank',
      hidden: false,
      background: { type: 'solid', color: '#FFFFFF', opacity: 1 },
      elements: extractedText ? [searchEl] : [],
      notes: '',
      animationsCount: 0,
      pdfPageIndex: p,
      dirty: false,
    });
  }

  const docId = makeId('pdfdoc');
  const doc: SlideFlowDocument = {
    id: docId,
    title: (options?.fileName ?? 'Document').replace(/\.pdf$/i, ''),
    filePath: options?.filePath,
    sourceFormat: 'pdf',
    readOnlySource: true,
    hasMacros: false,
    slideWidth,
    slideHeight,
    slides,
    sections: [],
    assets: {},
    theme: createDefaultTheme(),
    bookmarks: [],
    favorites: [],
    recentSlides: slides.length > 0 ? [0] : [],
    warnings: [
      {
        code: 'PDF_VECTOR_READER',
        severity: 'info',
        message: `Loaded ${pdfDoc.numPages} PDF page(s) in vector-zoom reading mode. Edits made in Edit Mode overlay on top of pages or can be exported to PDF/images.`,
      },
    ],
    dirty: false,
    lastModified: Date.now(),
  };

  let activeRenderTask: { cancel: () => void } | null = null;

  pdfRuntimeRegistry.set(docId, {
    document: doc,
    renderPageToCanvas: async (pageIndex, canvas, scale) => {
      const page = await pdfDoc.getPage(pageIndex + 1);
      const vp = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    },
    renderPageViewport: async (pageIndex, ctx, zoom, panX, panY, dpr) => {
      if (activeRenderTask) {
        try {
          activeRenderTask.cancel();
        } catch {
          // ignore
        }
      }
      const page = await pdfDoc.getPage(pageIndex + 1);
      const vp = page.getViewport({ scale: zoom * dpr });
      const task = page.render({
        canvasContext: ctx,
        viewport: vp,
        transform: [1, 0, 0, 1, panX * dpr, panY * dpr],
      });
      activeRenderTask = task;
      try {
        await task.promise;
      } catch {
        // Cancelled on rapid zoom/pan
      } finally {
        if (activeRenderTask === task) activeRenderTask = null;
      }
    },
  });

  return doc;
}
