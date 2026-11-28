import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AudienceSyncPayload } from '@shared/ipc';
import { SlideRenderer } from '@engine/renderer/slideRenderer';
import { fitSlide, type ViewportState } from '@engine/zoom/zoomEngine';
import { SlideCanvas } from './SlideCanvas';

/**
 * Clean Audience-Facing Display Window.
 * Strictly isolated from Presenter Notes, Editing Panels, Menus, or Internal Controls.
 */
export const AudienceView: React.FC = () => {
  const [payload, setPayload] = useState<AudienceSyncPayload | null>(null);
  const [frozenSnapshot, setFrozenSnapshot] = useState<AudienceSyncPayload | null>(null);
  const renderer = useMemo(() => new SlideRenderer(), []);
  const [viewport, setViewport] = useState<ViewportState>(() =>
    fitSlide(window.innerWidth || 1280, window.innerHeight || 720, 960, 540, 0)
  );
  const prevOutputRef = useRef<string>('normal');

  useEffect(() => {
    const unsub = window.slideflow?.onAudienceSync((nextPayload) => {
      const nextOut = nextPayload.presenterState.outputState;
      if (nextOut === 'frozen' && prevOutputRef.current !== 'frozen') {
        setFrozenSnapshot(payload ?? nextPayload);
      } else if (nextOut !== 'frozen') {
        setFrozenSnapshot(null);
      }
      prevOutputRef.current = nextOut;
      setPayload(nextPayload);
    });
    return () => {
      unsub?.();
    };
  }, [payload]);

  const effectivePayload =
    payload?.presenterState.outputState === 'frozen' && frozenSnapshot ? frozenSnapshot : payload;
  const doc = effectivePayload?.document;
  const pState = effectivePayload?.presenterState;

  useEffect(() => {
    if (!doc) return;
    const syncVp = () => {
      setViewport(fitSlide(window.innerWidth || 1280, window.innerHeight || 720, doc.slideWidth, doc.slideHeight, 0));
    };
    syncVp();
    window.addEventListener('resize', syncVp);
    return () => window.removeEventListener('resize', syncVp);
  }, [doc?.id, doc?.slideWidth, doc?.slideHeight]);

  if (!doc || !pState) {
    return (
      <div
        style={{
          width: '100vw',
          height: '100vh',
          background: '#000000',
          color: '#64748B',
          display: 'grid',
          placeItems: 'center',
          fontSize: 16,
        }}
      >
        SlideFlow Audience Display Ready
      </div>
    );
  }

  if (pState.outputState === 'black') {
    return <div style={{ width: '100vw', height: '100vh', background: '#000000' }} />;
  }
  if (pState.outputState === 'white') {
    return <div style={{ width: '100vw', height: '100vh', background: '#FFFFFF' }} />;
  }

  const slide = doc.slides[pState.currentSlideIndex] ?? doc.slides[0];
  const annotations = effectivePayload?.annotations[slide.id] ?? [];

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: '#000000',
        cursor: pState.showPointer ? 'default' : 'none',
        position: 'relative',
      }}
    >
      <SlideCanvas
        doc={doc}
        slide={slide}
        mode="audience"
        renderer={renderer}
        viewport={viewport}
        onViewportChange={setViewport}
        annotations={annotations}
        laserPoint={pState.showPointer ? pState.laserPoint : null}
        spotlightPoint={pState.showPointer ? pState.spotlightPoint : null}
        magnifierPoint={pState.showPointer ? pState.magnifierPoint : null}
        readOnly
      />
    </div>
  );
};
