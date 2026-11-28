import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { RenderDiagnostics } from '@engine/renderer/slideRenderer';
import {
  percentToZoom,
  stepZoomPreset,
  ZOOM_PRESETS_PERCENT,
  zoomToPercent,
  type ViewportState,
} from '@engine/zoom/zoomEngine';

interface BottomBarProps {
  currentSlideIndex: number;
  totalSlides: number;
  viewport: ViewportState;
  diagnostics: RenderDiagnostics | null;
  showDiagnostics: boolean;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onJumpToSlide: (idx: number) => void;
  onSetZoomPercent: (percent: number) => void;
  onFitSlide: () => void;
  onFitWidth: () => void;
  onFitHeight: () => void;
  onActualSize: () => void;
  onResetZoom: () => void;
}

export const BottomBar: React.FC<BottomBarProps> = ({
  currentSlideIndex,
  totalSlides,
  viewport,
  diagnostics,
  showDiagnostics,
  onPrevSlide,
  onNextSlide,
  onJumpToSlide,
  onSetZoomPercent,
  onFitSlide,
  onFitWidth,
  onFitHeight,
  onActualSize,
  onResetZoom,
}) => {
  const pct = zoomToPercent(viewport.zoom);
  const [manualInput, setManualInput] = useState<string | null>(null);
  const progressPct = totalSlides > 0 ? Math.round(((currentSlideIndex + 1) / totalSlides) * 100) : 0;

  // Logarithmic slider mapping for smooth control across 10% -> 3600%
  const minLog = Math.log(10);
  const maxLog = Math.log(3600);
  const sliderValue = Math.round(((Math.log(Math.max(10, Math.min(3600, pct))) - minLog) / (maxLog - minLog)) * 1000);

  return (
    <footer
      className="no-print"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '4px 12px',
        minHeight: 34,
        background: 'var(--bg-surface)',
        borderTop: '1px solid var(--border-subtle)',
        fontSize: 12,
        flexShrink: 0,
      }}
    >
      {/* Left: Slide Navigation & Reading Progress */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          className="sf-btn sf-icon-btn"
          disabled={currentSlideIndex <= 0}
          onClick={onPrevSlide}
          aria-label="Previous slide"
        >
          <ChevronLeft size={14} aria-hidden="true" />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ color: 'var(--text-muted)' }}>Slide</span>
          <input
            type="number"
            min={1}
            max={Math.max(1, totalSlides)}
            value={currentSlideIndex + 1}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              if (!Number.isNaN(val)) onJumpToSlide(Math.max(0, Math.min(totalSlides - 1, val - 1)));
            }}
            className="sf-input"
            style={{ width: 52, textAlign: 'center', minHeight: 22, padding: '2px 4px' }}
            aria-label="Current slide number"
          />
          <span style={{ color: 'var(--text-muted)' }}>/ {totalSlides}</span>
        </div>
        <button
          type="button"
          className="sf-btn sf-icon-btn"
          disabled={currentSlideIndex >= totalSlides - 1}
          onClick={onNextSlide}
          aria-label="Next slide"
        >
          <ChevronRight size={14} aria-hidden="true" />
        </button>
        <div
          title={`Reading progress: ${progressPct}%`}
          style={{
            width: 68,
            height: 5,
            borderRadius: 99,
            background: 'var(--bg-elevated)',
            overflow: 'hidden',
            marginLeft: 6,
          }}
        >
          <div style={{ width: `${progressPct}%`, height: '100%', background: 'var(--accent-primary)' }} />
        </div>
      </div>

      {/* Center: Diagnostics if enabled */}
      {showDiagnostics && diagnostics && (
        <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
          {diagnostics.renderMs}ms · {diagnostics.elementsDrawn} drawn / {diagnostics.elementsCulled} culled · {diagnostics.cachedImages} imgs ({diagnostics.mipLevelsTotal} mips)
        </div>
      )}

      {/* Right: 10% - 3600% Zoom Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" className="sf-btn" onClick={onFitSlide} title="Fit Slide to View" style={{ minHeight: 24, padding: '2px 7px' }}>
          <Maximize2 size={12} aria-hidden="true" />
          <span>Fit</span>
        </button>
        <button type="button" className="sf-btn" onClick={onFitWidth} title="Fit Width" style={{ minHeight: 24, padding: '2px 7px' }}>
          Width
        </button>
        <button type="button" className="sf-btn" onClick={onFitHeight} title="Fit Height" style={{ minHeight: 24, padding: '2px 7px' }}>
          Height
        </button>
        <button type="button" className="sf-btn" onClick={onActualSize} title="Actual Size (100%)" style={{ minHeight: 24, padding: '2px 7px' }}>
          100%
        </button>
        <button type="button" className="sf-btn sf-icon-btn" onClick={onResetZoom} title="Reset Zoom" style={{ minHeight: 24, minWidth: 24 }}>
          <RotateCcw size={12} aria-hidden="true" />
        </button>

        <span className="sf-divider-v" />

        <button
          type="button"
          className="sf-btn sf-icon-btn"
          onClick={() => onSetZoomPercent(Math.round(stepZoomPreset(viewport.zoom, 'out') * 100))}
          aria-label="Zoom out"
          style={{ minHeight: 24, minWidth: 24 }}
        >
          <ZoomOut size={13} aria-hidden="true" />
        </button>

        <input
          type="range"
          min={0}
          max={1000}
          value={sliderValue}
          onChange={(e) => {
            const t = Number(e.target.value) / 1000;
            const z = Math.exp(minLog + t * (maxLog - minLog));
            onSetZoomPercent(Math.round(z * 10) / 10);
          }}
          aria-label="Zoom percentage slider (10% to 3600%)"
          style={{ width: 110 }}
        />

        <button
          type="button"
          className="sf-btn sf-icon-btn"
          onClick={() => onSetZoomPercent(Math.round(stepZoomPreset(viewport.zoom, 'in') * 100))}
          aria-label="Zoom in"
          style={{ minHeight: 24, minWidth: 24 }}
        >
          <ZoomIn size={13} aria-hidden="true" />
        </button>

        <select
          className="sf-select"
          aria-label="Zoom presets"
          value={ZOOM_PRESETS_PERCENT.includes(Math.round(pct) as any) ? Math.round(pct) : ''}
          onChange={(e) => {
            if (e.target.value) onSetZoomPercent(Number(e.target.value));
          }}
          style={{ minHeight: 24, padding: '1px 6px', width: 82 }}
        >
          <option value="">{pct}%</option>
          {ZOOM_PRESETS_PERCENT.map((p) => (
            <option key={p} value={p}>
              {p}%
            </option>
          ))}
        </select>

        <input
          type="text"
          className="sf-input"
          aria-label="Manual zoom percentage"
          value={manualInput ?? `${pct}%`}
          onFocus={(e) => {
            setManualInput(String(pct));
            e.target.select();
          }}
          onChange={(e) => setManualInput(e.target.value)}
          onBlur={() => {
            if (manualInput !== null) {
              const parsed = parseFloat(manualInput.replace('%', ''));
              if (!Number.isNaN(parsed)) onSetZoomPercent(Math.round(percentToZoom(parsed) * 1000) / 10);
              setManualInput(null);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const parsed = parseFloat((manualInput ?? '').replace('%', ''));
              if (!Number.isNaN(parsed)) onSetZoomPercent(Math.round(percentToZoom(parsed) * 1000) / 10);
              setManualInput(null);
            }
          }}
          style={{ width: 64, textAlign: 'right', minHeight: 24, padding: '1px 6px' }}
        />
      </div>
    </footer>
  );
};
