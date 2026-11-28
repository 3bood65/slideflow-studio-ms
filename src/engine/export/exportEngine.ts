import { PDFDocument } from 'pdf-lib';
import type { AnnotationItem, SlideFlowDocument, SlideModel } from '@shared/documentModel';
import { SlideRenderer } from '@engine/renderer/slideRenderer';
import { fitSlide } from '@engine/zoom/zoomEngine';
import { getPdfBundle } from '@engine/parser/pdfParser';

export interface ExportOptions {
  format: 'pdf' | 'png' | 'jpeg';
  slideIndices: number[];
  scaleFactor: number; // 1, 2, 3, 4
  includeAnnotations: boolean;
  annotationsBySlide: Record<string, AnnotationItem[]>;
}

async function renderSlideToDataUrl(
  renderer: SlideRenderer,
  doc: SlideFlowDocument,
  slide: SlideModel,
  scaleFactor: number,
  mime: 'image/png' | 'image/jpeg',
  annotations?: AnnotationItem[]
): Promise<{ bytes: Uint8Array; widthPx: number; heightPx: number }> {
  const w = Math.max(64, Math.round(doc.slideWidth * scaleFactor));
  const h = Math.max(64, Math.round(doc.slideHeight * scaleFactor));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create offscreen 2D canvas for export');

  // Preload image assets used on this slide before exporting
  for (const el of slide.elements) {
    if (el.type === 'image' && doc.assets[el.assetId]) {
      await renderer.imageCache.ensureLoaded(doc.assets[el.assetId]);
    }
  }
  if (slide.background.type === 'image' && slide.background.imageAssetId && doc.assets[slide.background.imageAssetId]) {
    await renderer.imageCache.ensureLoaded(doc.assets[slide.background.imageAssetId]);
  }

  // Render underlying PDF page if source was PDF
  const pdfBundle = doc.sourceFormat === 'pdf' ? getPdfBundle(doc.id) : undefined;
  let isPdfBackdrop = false;
  if (pdfBundle && slide.pdfPageIndex) {
    await pdfBundle.renderPageToCanvas(slide.pdfPageIndex - 1, canvas, scaleFactor);
    isPdfBackdrop = true;
  }

  const vp = fitSlide(doc.slideWidth, doc.slideHeight, doc.slideWidth, doc.slideHeight, 0);
  renderer.renderSlideToCanvas(
    ctx,
    doc,
    slide,
    vp,
    scaleFactor,
    { skipBaseBackdrop: isPdfBackdrop },
    annotations
  );

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
      mime,
      mime === 'image/jpeg' ? 0.94 : 1.0
    );
  });
  const arr = new Uint8Array(await blob.arrayBuffer());
  return { bytes: arr, widthPx: w, heightPx: h };
}

export async function exportSlidesToPdfBytes(
  doc: SlideFlowDocument,
  options: Omit<ExportOptions, 'format'>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(doc.title);
  pdfDoc.setCreator('SlideFlow Studio');

  const renderer = new SlideRenderer();
  const indices =
    options.slideIndices.length > 0
      ? options.slideIndices
      : doc.slides.map((_, idx) => idx);

  for (const idx of indices) {
    const slide = doc.slides[idx];
    if (!slide) continue;
    const annotations = options.includeAnnotations ? options.annotationsBySlide[slide.id] : undefined;
    const { bytes } = await renderSlideToDataUrl(
      renderer,
      doc,
      slide,
      Math.max(2, options.scaleFactor),
      'image/png',
      annotations
    );
    const embedded = await pdfDoc.embedPng(bytes);
    const page = pdfDoc.addPage([doc.slideWidth, doc.slideHeight]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: doc.slideWidth,
      height: doc.slideHeight,
    });
  }

  return pdfDoc.save();
}

export async function exportSlideToImageBytes(
  doc: SlideFlowDocument,
  slideIndex: number,
  format: 'png' | 'jpeg',
  scaleFactor: number,
  annotations?: AnnotationItem[]
): Promise<Uint8Array> {
  const slide = doc.slides[slideIndex];
  if (!slide) throw new Error(`Slide index ${slideIndex} out of range`);
  const renderer = new SlideRenderer();
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const { bytes } = await renderSlideToDataUrl(renderer, doc, slide, scaleFactor, mime, annotations);
  return bytes;
}
