import React from 'react';
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Highlighter,
  Lock,
  Minus,
  MousePointer,
  Pen,
  Redo2,
  Search,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Type,
  Undo2,
  Unlock,
} from 'lucide-react';
import type { AnnotationTool } from '@shared/documentModel';
import type { SmartBoardSettings } from '@shared/settings';
import type { AnnotationToolSettings } from '@engine/annotations/annotationEngine';

interface AnnotationToolbarProps {
  settings: AnnotationToolSettings;
  onChange: (next: AnnotationToolSettings) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearSlide: () => void;
  smartBoardMode?: boolean;
  smartBoardSettings?: SmartBoardSettings;
  onChangeSmartBoardSettings?: (patch: Partial<SmartBoardSettings>) => void;
}

const COLORS = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#A855F7', '#0F172A', '#FFFFFF'];

export const AnnotationToolbar: React.FC<AnnotationToolbarProps> = ({
  settings,
  onChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearSlide,
  smartBoardMode = false,
  smartBoardSettings,
  onChangeSmartBoardSettings,
}) => {
  const scaleClass =
    smartBoardMode && smartBoardSettings?.toolbarScale === 'xl'
      ? 'sf-smartboard-xl'
      : smartBoardMode
      ? 'sf-smartboard-large'
      : '';

  const tools: Array<{ id: AnnotationTool; label: string; icon: React.ReactNode }> = [
    { id: 'none', label: 'Pointer / Navigate', icon: <MousePointer size={15} aria-hidden="true" /> },
    { id: 'laser', label: 'Laser Pointer', icon: <Sparkles size={15} aria-hidden="true" /> },
    { id: 'spotlight', label: 'Spotlight', icon: <Sun size={15} aria-hidden="true" /> },
    { id: 'magnifier', label: 'Magnifier Loupe', icon: <Search size={15} aria-hidden="true" /> },
    { id: 'pen', label: 'Freehand Pen', icon: <Pen size={15} aria-hidden="true" /> },
    { id: 'highlighter', label: 'Highlighter', icon: <Highlighter size={15} aria-hidden="true" /> },
    { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight size={15} aria-hidden="true" /> },
    { id: 'line', label: 'Line', icon: <Minus size={15} aria-hidden="true" /> },
    { id: 'rect', label: 'Rectangle', icon: <Square size={15} aria-hidden="true" /> },
    { id: 'circle', label: 'Circle', icon: <Circle size={15} aria-hidden="true" /> },
    { id: 'text', label: 'Text Note', icon: <Type size={15} aria-hidden="true" /> },
    { id: 'eraser', label: 'Eraser', icon: <Eraser size={15} aria-hidden="true" /> },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Annotation and pointer tools"
      className={scaleClass}
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        padding: smartBoardMode ? '8px 14px' : '6px 10px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-strong)',
        borderRadius: 12,
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {tools.map((t) => (
        <button
          key={t.id}
          type="button"
          className="sf-btn"
          aria-pressed={settings.tool === t.id}
          onClick={() => onChange({ ...settings, tool: t.id })}
          title={t.label}
        >
          {t.icon}
          {smartBoardMode && <span>{t.label.split(' ')[0]}</span>}
        </button>
      ))}

      <span className="sf-divider-v" />

      {/* Color Swatches */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Ink color ${c}`}
            onClick={() => onChange({ ...settings, color: c })}
            style={{
              width: smartBoardMode ? 28 : 20,
              height: smartBoardMode ? 28 : 20,
              borderRadius: '50%',
              background: c,
              border: settings.color === c ? '2px solid var(--accent-primary)' : '1px solid var(--border-strong)',
              cursor: 'pointer',
            }}
          />
        ))}
        <input
          type="color"
          value={settings.color}
          onChange={(e) => onChange({ ...settings, color: e.target.value })}
          aria-label="Custom ink color"
          style={{ width: 26, height: 26, border: 'none', background: 'transparent', padding: 0 }}
        />
      </div>

      <span className="sf-divider-v" />

      <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
        <span>Size</span>
        <input
          type="range"
          min={1}
          max={16}
          step={0.5}
          value={settings.thickness}
          onChange={(e) => onChange({ ...settings, thickness: Number(e.target.value) })}
          style={{ width: 64 }}
        />
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
        <span>Opacity</span>
        <input
          type="range"
          min={20}
          max={100}
          value={Math.round(settings.opacity * 100)}
          onChange={(e) => onChange({ ...settings, opacity: Number(e.target.value) / 100 })}
          style={{ width: 56 }}
        />
      </label>

      <button
        type="button"
        className="sf-btn"
        aria-pressed={settings.temporary}
        onClick={() => onChange({ ...settings, temporary: !settings.temporary })}
        title="Temporary strokes fade automatically after 5 seconds"
      >
        <span>{settings.temporary ? 'Temp Ink' : 'Persistent'}</span>
      </button>

      <span className="sf-divider-v" />

      <button type="button" className="sf-btn" disabled={!canUndo} onClick={onUndo} title="Undo Annotation">
        <Undo2 size={14} aria-hidden="true" />
      </button>
      <button type="button" className="sf-btn" disabled={!canRedo} onClick={onRedo} title="Redo Annotation">
        <Redo2 size={14} aria-hidden="true" />
      </button>
      <button type="button" className="sf-btn sf-btn-danger" onClick={onClearSlide} title="Clear Slide Annotations">
        <Trash2 size={14} aria-hidden="true" />
      </button>

      {smartBoardMode && smartBoardSettings && onChangeSmartBoardSettings && (
        <>
          <span className="sf-divider-v" />
          <button
            type="button"
            className="sf-btn"
            aria-pressed={smartBoardSettings.touchLock}
            onClick={() => onChangeSmartBoardSettings({ touchLock: !smartBoardSettings.touchLock })}
            title="Touch Lock (Ignore accidental finger touches while drawing with stylus)"
          >
            {smartBoardSettings.touchLock ? <Lock size={14} aria-hidden="true" /> : <Unlock size={14} aria-hidden="true" />}
            <span>{smartBoardSettings.touchLock ? 'Touch Locked' : 'Touch Active'}</span>
          </button>
        </>
      )}
    </div>
  );
};
