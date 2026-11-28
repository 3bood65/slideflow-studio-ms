import React, { useEffect, useRef, useState } from 'react';
import type { AnnotationItem, SlideFlowDocument, SlideModel } from '@shared/documentModel';
import { SlideRenderer } from '@engine/renderer/slideRenderer';
import { fitSlide } from '@engine/zoom/zoomEngine';
import { getPdfBundle } from '@engine/parser/pdfParser';

interface SlideThumbnailProps {
  doc: SlideFlowDocument;
  slide: SlideModel;
  renderer: SlideRenderer;
  width?: number;
  annotations?: AnnotationItem[];
}

export const SlideThumbnail: React.FC<SlideThumbnailProps> = ({
  doc,
  slide,
  renderer,
  width = 168,
  annotations,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  const aspect = doc.slideHeight / Math.max(1, doc.slideWidth);
  const height = Math.max(48, Math.round(width * aspect));

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
        }
      },
      { rootMargin: '220px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = async () => {
      const pdfBundle = doc.sourceFormat === 'pdf' ? getPdfBundle(doc.id) : undefined;
      if (pdfBundle && slide.pdfPageIndex) {
        const vp = fitSlide(width, height, doc.slideWidth, doc.slideHeight, 0);
        await pdfBundle.renderPageViewport(slide.pdfPageIndex - 1, ctx, vp.zoom, vp.panX, vp.panY, dpr);
        renderer.renderSlideToCanvas(
          ctx,
          doc,
          slide,
          vp,
          dpr,
          { skipBaseBackdrop: true },
          annotations
        );
      } else {
        const vp = fitSlide(width, height, doc.slideWidth, doc.slideHeight, 0);
        renderer.renderSlideToCanvas(ctx, doc, slide, vp, dpr, undefined, annotations);
      }
    };
    void render();
  }, [visible, doc, slide, renderer, width, height, annotations]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        display: 'block',
        borderRadius: 4,
        background: '#ffffff',
      }}
    />
  );
};
