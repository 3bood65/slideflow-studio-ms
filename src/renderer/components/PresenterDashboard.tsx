import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Square,
  Tv,
  XCircle,
} from 'lucide-react';
import type { AnnotationItem, SlideFlowDocument } from '@shared/documentModel';
import type { LivePresenterState } from '@shared/ipc';
import type { SmartBoardSettings } from '@shared/settings';
import { AnnotationStore, type AnnotationToolSettings } from '@engine/annotations/annotationEngine';
import { SlideRenderer } from '@engine/renderer/slideRenderer';
import { fitSlide, type ViewportState } from '@engine/zoom/zoomEngine';
import { AnnotationToolbar } from './AnnotationToolbar';
import { SlideCanvas } from './SlideCanvas';
import { SlideThumbnail } from './SlideThumbnail';

interface PresenterDashboardProps {
  doc: SlideFlowDocument;
  renderer: SlideRenderer;
  presenterState: LivePresenterState;
  viewport: ViewportState;
  onViewportChange: (vp: ViewportState) => void;
  annotationsBySlide: Record<string, AnnotationItem[]>;
  annotationStore: AnnotationStore;
  annotationSettings: AnnotationToolSettings;
  onChangeAnnotationSettings: (next: AnnotationToolSettings) => void;
  onAnnotationsChanged: () => void;
  smartBoardSettings: SmartBoardSettings;
  onJumpToSlide: (idx: number) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onStartFromBeginning: () => void;
  onStartFromCurrent: () => void;
  onToggleOutputState: (state: LivePresenterState['outputState']) => void;
  onTogglePointerVisible: () => void;
  onToggleTimerRunning: () => void;
  onResetTimers: () => void;
  onSetCountdownMinutes: (mins: number) => void;
  onPointerActivity: (
    kind: 'laser' | 'spotlight' | 'magnifier',
    pt: { x: number; y: number; active: boolean } | null
  ) => void;
  onToggleAudienceWindow: (windowed: boolean) => void;
  onOpenDisplays: () => void;
  onEndPresentation: () => void;
}

function formatClock(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PresenterDashboard: React.FC<PresenterDashboardProps> = ({
  doc,
  renderer,
  presenterState,
  viewport,
  onViewportChange,
  annotationsBySlide,
  annotationStore,
  annotationSettings,
  onChangeAnnotationSettings,
  onAnnotationsChanged,
  smartBoardSettings,
  onJumpToSlide,
  onPrevSlide,
  onNextSlide,
  onStartFromBeginning,
  onStartFromCurrent,
  onToggleOutputState,
  onTogglePointerVisible,
  onToggleTimerRunning,
  onResetTimers,
  onSetCountdownMinutes,
  onPointerActivity,
  onToggleAudienceWindow,
  onOpenDisplays,
  onEndPresentation,
}) => {
  const [notesFontSize, setNotesFontSize] = useState(16);
  const [wallClock, setWallClock] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);
  const endDialogRef = useRef<HTMLDialogElement | null>(null);

  const curSlide = doc.slides[presenterState.currentSlideIndex] ?? doc.slides[0];
  const nextSlide = doc.slides[presenterState.currentSlideIndex + 1];

  useEffect(() => {
    const id = window.setInterval(() => {
      setWallClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const revealToolbar = () => {
    setToolbarVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setToolbarVisible(false), 5500);
  };

  useEffect(() => {
    revealToolbar();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const progressPct =
    doc.slides.length > 0 ? Math.round(((presenterState.currentSlideIndex + 1) / doc.slides.length) * 100) : 0;

  return (
    <div
      onMouseMove={revealToolbar}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#050811',
        color: '#F8FAFC',
        padding: 12,
        gap: 12,
        position: 'relative',
      }}
    >
      {/* Top Presenter Telemetry Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '8px 14px',
          background: '#0F172A',
          border: '1px solid rgba(148, 163, 184, 0.2)',
          borderRadius: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Slide {presenterState.currentSlideIndex + 1} / {doc.slides.length}
          </div>
          <div style={{ width: 140, height: 6, background: '#1E293B', borderRadius: 99, overflow: 'hidden' }}>
            <div style={{ width: `${progressPct}%`, height: '100%', background: '#3B82F6' }} />
          </div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: 99,
              background: presenterState.audienceConnected ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.18)',
              color: presenterState.audienceConnected ? '#34D399' : '#FBBF24',
            }}
          >
            {presenterState.audienceConnected ? 'Audience Output Live' : 'Audience Window Closed'}
          </span>
          {presenterState.outputState !== 'normal' && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: 99,
                background: 'rgba(239, 68, 68, 0.2)',
                color: '#F87171',
                textTransform: 'uppercase',
              }}
            >
              Output: {presenterState.outputState}
            </span>
          )}
        </div>

        {/* Timers & Wall Clock */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontFamily: 'var(--font-mono)' }}>
          <div>
            <span style={{ fontSize: 10, color: '#94A3B8', display: 'block' }}>ELAPSED</span>
            <span style={{ fontSize: 17, fontWeight: 700 }}>{formatClock(presenterState.elapsedSeconds)}</span>
          </div>
          <div>
            <span style={{ fontSize: 10, color: '#94A3B8', display: 'block' }}>COUNTDOWN</span>
            <span
              style={{
                fontSize: 17,
                fontWeight: 700,
                color: presenterState.countdownSeconds <= 60 ? '#F87171' : '#38BDF8',
              }}
            >
              {formatClock(presenterState.countdownSeconds)}
            </span>
          </div>
          <div>
            <span style={{ fontSize: 10, color: '#94A3B8', display: 'block' }}>CLOCK</span>
            <span style={{ fontSize: 17, fontWeight: 700 }}>{wallClock}</span>
          </div>

          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="sf-btn sf-btn-outline" onClick={onToggleTimerRunning}>
              {presenterState.timerRunning ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
              <span>{presenterState.timerRunning ? 'Pause' : 'Resume'}</span>
            </button>
            <button type="button" className="sf-btn sf-btn-outline" onClick={onResetTimers} title="Reset timers">
              <RotateCcw size={13} aria-hidden="true" />
            </button>
            <select
              className="sf-select"
              aria-label="Countdown preset"
              value=""
              onChange={(e) => {
                if (e.target.value) onSetCountdownMinutes(Number(e.target.value));
              }}
            >
              <option value="">Timer…</option>
              <option value="5">5 min</option>
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="45">45 min</option>
              <option value="60">60 min</option>
            </select>
          </div>
        </div>

        {/* Audience Window & End Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="sf-btn sf-btn-primary"
            onClick={() => onToggleAudienceWindow(false)}
          >
            <Tv size={14} aria-hidden="true" />
            <span>{presenterState.audienceConnected ? 'Refocus Fullscreen Audience' : 'Launch Fullscreen Audience'}</span>
          </button>
          <button type="button" className="sf-btn sf-btn-outline" onClick={() => onToggleAudienceWindow(true)}>
            Windowed Audience
          </button>
          <button type="button" className="sf-btn sf-btn-outline" onClick={onOpenDisplays}>
            <Monitor size={14} aria-hidden="true" />
            <span>Displays</span>
          </button>
          <button
            type="button"
            className="sf-btn sf-btn-danger"
            onClick={() => endDialogRef.current?.showModal()}
          >
            <XCircle size={14} aria-hidden="true" />
            <span>End Show</span>
          </button>
        </div>
      </div>

      {/* Main Split: Current Slide Stage + Right Next Slide & Speaker Notes */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.65fr 1fr', gap: 12, flex: 1, minHeight: 0 }}>
        {/* Left: Current Live Slide Interactive Canvas */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            background: '#0F172A',
            borderRadius: 12,
            border: '1px solid rgba(148, 163, 184, 0.2)',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid rgba(148, 163, 184, 0.16)' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#94A3B8' }}>CURRENT SLIDE (LIVE INTERACTIVE)</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="sf-btn sf-btn-outline" onClick={onStartFromBeginning}>
                Start 1
              </button>
              <button type="button" className="sf-btn sf-btn-outline" onClick={onStartFromCurrent}>
                From Current
              </button>
              <button
                type="button"
                className="sf-btn"
                aria-pressed={presenterState.outputState === 'black'}
                onClick={() => onToggleOutputState(presenterState.outputState === 'black' ? 'normal' : 'black')}
              >
                <Square size={12} fill="#000000" aria-hidden="true" />
                <span>Black</span>
              </button>
              <button
                type="button"
                className="sf-btn"
                aria-pressed={presenterState.outputState === 'white'}
                onClick={() => onToggleOutputState(presenterState.outputState === 'white' ? 'normal' : 'white')}
              >
                <Square size={12} fill="#FFFFFF" aria-hidden="true" />
                <span>White</span>
              </button>
              <button
                type="button"
                className="sf-btn"
                aria-pressed={presenterState.outputState === 'frozen'}
                onClick={() => onToggleOutputState(presenterState.outputState === 'frozen' ? 'normal' : 'frozen')}
              >
                <Snowflake size={12} aria-hidden="true" />
                <span>Freeze</span>
              </button>
              <button
                type="button"
                className="sf-btn"
                aria-pressed={!presenterState.showPointer}
                onClick={onTogglePointerVisible}
              >
                {presenterState.showPointer ? <Eye size={12} aria-hidden="true" /> : <EyeOff size={12} aria-hidden="true" />}
                <span>{presenterState.showPointer ? 'Pointer On' : 'Pointer Hidden'}</span>
              </button>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
            <SlideCanvas
              doc={doc}
              slide={curSlide}
              mode="presenter"
              renderer={renderer}
              viewport={viewport}
              onViewportChange={onViewportChange}
              annotations={annotationsBySlide[curSlide.id] ?? []}
              annotationStore={annotationStore}
              annotationSettings={annotationSettings}
              onAnnotationsChanged={onAnnotationsChanged}
              laserPoint={presenterState.showPointer ? presenterState.laserPoint : null}
              spotlightPoint={presenterState.showPointer ? presenterState.spotlightPoint : null}
              magnifierPoint={presenterState.showPointer ? presenterState.magnifierPoint : null}
              onPointerActivity={onPointerActivity}
              onNextSlide={onNextSlide}
              onPrevSlide={onPrevSlide}
              onJumpToSlide={onJumpToSlide}
              smartBoardSettings={smartBoardSettings}
            />
          </div>

          {/* Big Presenter Navigation Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderTop: '1px solid rgba(148, 163, 184, 0.16)' }}>
            <button
              type="button"
              className="sf-btn sf-btn-outline"
              style={{ minHeight: 42, padding: '8px 20px', fontSize: 14 }}
              disabled={presenterState.currentSlideIndex <= 0}
              onClick={onPrevSlide}
            >
              <ChevronLeft size={18} aria-hidden="true" />
              <span>Previous</span>
            </button>

            <select
              className="sf-select"
              aria-label="Jump to slide"
              value={presenterState.currentSlideIndex}
              onChange={(e) => onJumpToSlide(Number(e.target.value))}
              style={{ minWidth: 200, minHeight: 38 }}
            >
              {doc.slides.map((s, idx) => (
                <option key={s.id} value={idx}>
                  {idx + 1}. {s.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="sf-btn sf-btn-primary"
              style={{ minHeight: 42, padding: '8px 24px', fontSize: 14 }}
              disabled={presenterState.currentSlideIndex >= doc.slides.length - 1}
              onClick={onNextSlide}
            >
              <span>Next Slide</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right: Next Slide Preview + Speaker Notes */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          <div
            style={{
              background: '#0F172A',
              borderRadius: 12,
              border: '1px solid rgba(148, 163, 184, 0.2)',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: '#94A3B8' }}>
              <span>NEXT SLIDE PREVIEW</span>
              <span>{nextSlide ? `Slide ${nextSlide.index + 1}` : 'End of Presentation'}</span>
            </div>
            {nextSlide ? (
              <SlideThumbnail
                doc={doc}
                slide={nextSlide}
                renderer={renderer}
                width={300}
                annotations={annotationsBySlide[nextSlide.id]}
              />
            ) : (
              <div style={{ width: 300, height: 168, display: 'grid', placeItems: 'center', background: '#020617', borderRadius: 8, color: '#64748B' }}>
                End of Presentation
              </div>
            )}
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              background: '#0F172A',
              borderRadius: 12,
              border: '1px solid rgba(148, 163, 184, 0.2)',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#94A3B8' }}>SPEAKER NOTES</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="sf-btn sf-btn-outline" onClick={() => setNotesFontSize((s) => Math.max(12, s - 2))}>
                  A-
                </button>
                <button type="button" className="sf-btn sf-btn-outline" onClick={() => setNotesFontSize((s) => Math.min(34, s + 2))}>
                  A+
                </button>
              </div>
            </div>
            <div
              className="sf-scroll"
              style={{
                flex: 1,
                fontSize: notesFontSize,
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
                color: curSlide.notes ? '#F1F5F9' : '#64748B',
              }}
            >
              {curSlide.notes || 'No speaker notes on this slide.'}
            </div>
          </div>
        </div>
      </div>

      {/* Auto-Hiding Floating Annotation & Pointer Toolbar */}
      <div
        style={{
          position: 'absolute',
          bottom: 78,
          left: '50%',
          transform: `translate(-50%, ${toolbarVisible ? '0' : '16px'})`,
          opacity: toolbarVisible ? 1 : 0.14,
          transition: 'opacity 220ms ease, transform 220ms ease',
          zIndex: 30,
        }}
        onMouseEnter={() => setToolbarVisible(true)}
      >
        <AnnotationToolbar
          settings={annotationSettings}
          onChange={onChangeAnnotationSettings}
          canUndo={annotationStore.canUndo()}
          canRedo={annotationStore.canRedo()}
          onUndo={() => {
            annotationStore.undo();
            onAnnotationsChanged();
          }}
          onRedo={() => {
            annotationStore.redo();
            onAnnotationsChanged();
          }}
          onClearSlide={() => {
            annotationStore.clearSlide(curSlide.id);
            onAnnotationsChanged();
          }}
        />
      </div>

      {/* End Presentation Confirmation Modal */}
      <dialog ref={endDialogRef} className="sf-dialog" aria-labelledby="end-show-title">
        <div style={{ padding: 20 }}>
          <h1 id="end-show-title" style={{ margin: '0 0 8px', fontSize: 18 }}>
            End Presentation?
          </h1>
          <p style={{ margin: '0 0 18px', color: 'var(--text-secondary)', fontSize: 13 }}>
            This will close the audience display window and return to Reading/Edit mode. Any live annotations stay safely in your session unless cleared.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="sf-btn sf-btn-outline"
              autoFocus
              onClick={() => endDialogRef.current?.close()}
            >
              Keep Presenting
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-danger"
              onClick={() => {
                endDialogRef.current?.close();
                onEndPresentation();
              }}
            >
              End Presentation
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};
