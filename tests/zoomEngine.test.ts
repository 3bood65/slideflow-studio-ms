import { describe, expect, it } from 'vitest';
import {
  actualSize,
  clampZoom,
  fitHeight,
  fitSlide,
  fitWidth,
  getVisibleSlideBounds,
  isRectVisibleInBounds,
  percentToZoom,
  screenToSlide,
  slideToScreen,
  stepZoomPreset,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_PRESETS_PERCENT,
  zoomAtPoint,
  zoomToPercent,
  type ViewportState,
} from '../src/engine/zoom/zoomEngine';
import { hitTestSelectionHandles } from '../src/engine/editor/selectionEngine';
import { createShapeElement } from '../src/engine/document/documentFactory';

describe('Zoom Engine (10% - 3600%)', () => {
  const baseViewport: ViewportState = {
    zoom: 1,
    panX: 120,
    panY: 80,
    viewportWidth: 1280,
    viewportHeight: 800,
  };

  it('supports every required preset from 10% to 3600%', () => {
    const required = [10, 25, 50, 75, 100, 125, 150, 200, 300, 400, 600, 800, 1200, 1600, 2400, 3000, 3600];
    expect([...ZOOM_PRESETS_PERCENT]).toEqual(required);
    expect(ZOOM_MIN).toBeCloseTo(0.1, 6);
    expect(ZOOM_MAX).toBeCloseTo(36.0, 6);
    expect(clampZoom(0.01)).toBe(0.1);
    expect(clampZoom(120)).toBe(36.0);
  });

  it.each([10, 100, 400, 800, 1600, 2400, 3600])(
    'preserves exact cursor focal point when zooming to %d%%',
    (targetPercent) => {
      const focalX = 643;
      const focalY = 419;
      const slideBefore = screenToSlide(baseViewport, focalX, focalY);
      const next = zoomAtPoint(baseViewport, percentToZoom(targetPercent), focalX, focalY);
      const slideAfter = screenToSlide(next, focalX, focalY);

      expect(zoomToPercent(next.zoom)).toBe(targetPercent);
      expect(slideAfter.x).toBeCloseTo(slideBefore.x, 8);
      expect(slideAfter.y).toBeCloseTo(slideBefore.y, 8);

      const roundTripScreen = slideToScreen(next, slideBefore.x, slideBefore.y);
      expect(roundTripScreen.x).toBeCloseTo(focalX, 8);
      expect(roundTripScreen.y).toBeCloseTo(focalY, 8);
    }
  );

  it('steps cleanly across presets up and down', () => {
    let z = percentToZoom(100);
    z = stepZoomPreset(z, 'in');
    expect(zoomToPercent(z)).toBe(125);
    z = stepZoomPreset(percentToZoom(3000), 'in');
    expect(zoomToPercent(z)).toBe(3600);
    z = stepZoomPreset(percentToZoom(25), 'out');
    expect(zoomToPercent(z)).toBe(10);
  });

  it('computes accurate fitSlide, fitWidth, fitHeight, and actualSize viewports', () => {
    const fs = fitSlide(1000, 600, 960, 540, 20);
    expect(fs.zoom).toBeCloseTo(Math.min(960 / 960, 560 / 540), 5);
    const fw = fitWidth(1000, 600, 960, 540, 20);
    expect(fw.zoom).toBeCloseTo(960 / 960, 5);
    const fh = fitHeight(1000, 600, 960, 540, 20);
    expect(fh.zoom).toBeCloseTo(560 / 540, 5);
    const act = actualSize(1000, 600, 960, 540);
    expect(act.zoom).toBe(1);
  });

  it('culls offscreen elements accurately at extreme 3600% magnification', () => {
    const zoomed = zoomAtPoint(baseViewport, 36.0, 640, 400);
    const visible = getVisibleSlideBounds(zoomed, 20);
    const farElement = { x: 0, y: 0, width: 20, height: 20 };
    const centerSlidePt = screenToSlide(zoomed, 640, 400);
    const centerElement = { x: centerSlidePt.x - 2, y: centerSlidePt.y - 2, width: 4, height: 4 };

    expect(isRectVisibleInBounds(farElement, visible)).toBe(false);
    expect(isRectVisibleInBounds(centerElement, visible)).toBe(true);
  });

  it('keeps selection handle hit-testing accurate at 3600% zoom', () => {
    const shape = createShapeElement('rect', 200, 150, 120, 80);
    const vp3600 = zoomAtPoint(baseViewport, 36.0, 500, 300);
    // Test SE corner handle (320, 230) with slight screen-space offset (~4 screen px => ~0.11 pt at 36x!)
    const hit = hitTestSelectionHandles([shape], 320 + 0.1, 230 - 0.1, vp3600, false);
    expect(hit).toBe('se');
    // At 3600% zoom, 1.5 pt away is 54 screen pixels away -> must NOT hit!
    const miss = hitTestSelectionHandles([shape], 320 + 1.5, 230, vp3600, false);
    expect(miss).toBeNull();
  });
});
