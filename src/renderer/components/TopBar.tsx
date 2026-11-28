import React from 'react';
import {
  ArrowRight,
  Circle,
  Download,
  FilePlus,
  FolderOpen,
  Grid,
  Hand,
  Image,
  Monitor,
  MousePointer,
  PenTool,
  Play,
  Printer,
  Redo2,
  Save,
  Settings,
  Sparkles,
  Square,
  SunMoon,
  Type,
  Undo2,
  X,
  RefreshCw,
} from 'lucide-react';
import type { AppMode, ShapeKind, SlideFlowDocument, SlideLayoutKind } from '@shared/documentModel';
import type { EditorGridSettings, RecentFileEntry } from '@shared/settings';
import type { AlignMode } from '@engine/editor/selectionEngine';
import { ZOOM_PRESETS_PERCENT } from '@engine/zoom/zoomEngine';
import { DropdownMenu, type MenuEntry } from './DropdownMenu';
import type { EditCanvasTool } from './SlideCanvas';

interface TopBarProps {
  openDocs: SlideFlowDocument[];
  activeDoc: SlideFlowDocument | null;
  mode: AppMode;
  theme: 'dark' | 'light';
  isPresenting: boolean;
  hasPendingEdits: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  editTool: EditCanvasTool;
  gridSettings: EditorGridSettings;
  recentFiles: RecentFileEntry[];
  sampleFiles: Array<{ name: string; path: string }>;
  hasSelectedElements: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  canDistribute: boolean;
  onSelectDocTab: (docId: string) => void;
  onCloseDocTab: (docId: string) => void;
  onNewDeck: () => void;
  onOpenFile: () => void;
  onOpenRecentOrSample: (filePath: string) => void;
  onImportSlides: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangeMode: (mode: AppMode) => void;
  onToggleTheme: () => void;
  onOpenExport: () => void;
  onPrint: () => void;
  onOpenDisplays: () => void;
  onOpenSettings: () => void;
  onOpenWarnings: () => void;
  onSetEditTool: (tool: EditCanvasTool) => void;
  onAddSlideLayout: (layout: SlideLayoutKind) => void;
  onInsertTextBox: () => void;
  onInsertImage: () => void;
  onInsertShape: (kind: ShapeKind) => void;
  onInsertLine: (arrow: boolean, connector?: boolean) => void;
  onFormatText: (action: 'bold' | 'italic' | 'underline' | 'strike' | 'left' | 'center' | 'right' | 'bullet' | 'number' | 'incSize' | 'decSize') => void;
  onArrange: (action: 'group' | 'ungroup' | 'forward' | 'backward' | 'front' | 'back' | 'lock' | 'distH' | 'distV' | AlignMode) => void;
  onUpdateGridSettings: (patch: Partial<EditorGridSettings>) => void;
  onSetZoomPercent: (pct: number) => void;
  onFitSlide: () => void;
  onFitWidth: () => void;
  onFitHeight: () => void;
  onApplyLiveChangesToAudience: () => void;
  onPreviewLiveChanges: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  openDocs,
  activeDoc,
  mode,
  theme,
  isPresenting,
  hasPendingEdits,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  editTool,
  gridSettings,
  recentFiles,
  sampleFiles,
  hasSelectedElements,
  canGroup,
  canUngroup,
  canDistribute,
  onSelectDocTab,
  onCloseDocTab,
  onNewDeck,
  onOpenFile,
  onOpenRecentOrSample,
  onImportSlides,
  onSave,
  onSaveAs,
  onUndo,
  onRedo,
  onChangeMode,
  onToggleTheme,
  onOpenExport,
  onPrint,
  onOpenDisplays,
  onOpenSettings,
  onOpenWarnings,
  onSetEditTool,
  onAddSlideLayout,
  onInsertTextBox,
  onInsertImage,
  onInsertShape,
  onInsertLine,
  onFormatText,
  onArrange,
  onUpdateGridSettings,
  onSetZoomPercent,
  onFitSlide,
  onFitWidth,
  onFitHeight,
  onApplyLiveChangesToAudience,
  onPreviewLiveChanges,
}) => {
  const fileMenuItems: MenuEntry[] = [
    { id: 'new', label: 'New Presentation', shortcut: 'Cmd+N', onSelect: onNewDeck },
    { id: 'open', label: 'Open File…', shortcut: 'Cmd+O', onSelect: onOpenFile },
    { id: 'import', label: 'Import Slides from PPTX…', onSelect: onImportSlides },
    { id: 'd1', label: '', divider: true },
    { id: 'save', label: 'Save', shortcut: 'Cmd+S', onSelect: onSave },
    { id: 'saveas', label: 'Save As PPTX…', shortcut: 'Shift+Cmd+S', onSelect: onSaveAs },
    { id: 'export', label: 'Export PDF / PNG / JPEG…', onSelect: onOpenExport },
    { id: 'print', label: 'Print…', shortcut: 'Cmd+P', onSelect: onPrint },
    { id: 'd2', label: '', divider: true },
    { id: 'warn', label: `Compatibility Report (${activeDoc?.warnings.length ?? 0})`, onSelect: onOpenWarnings },
    ...(recentFiles.length > 0
      ? [
          { id: 'd-rec', label: '', divider: true },
          ...recentFiles.slice(0, 5).map((r, i) => ({
            id: `rec-${i}`,
            label: `Recent: ${r.title}`,
            onSelect: () => onOpenRecentOrSample(r.filePath),
          })),
        ]
      : []),
    ...(sampleFiles.length > 0
      ? [
          { id: 'd-smp', label: '', divider: true },
          ...sampleFiles.map((s, i) => ({
            id: `smp-${i}`,
            label: `Sample: ${s.name}`,
            onSelect: () => onOpenRecentOrSample(s.path),
          })),
        ]
      : []),
  ];

  const insertMenuItems: MenuEntry[] = [
    { id: 'slide-tc', label: 'New Slide (Title & Content)', onSelect: () => onAddSlideLayout('titleAndContent') },
    { id: 'slide-blank', label: 'New Blank Slide', onSelect: () => onAddSlideLayout('blank') },
    { id: 'slide-two', label: 'New Two-Column Slide', onSelect: () => onAddSlideLayout('twoContent') },
    { id: 'd1', label: '', divider: true },
    { id: 'txt', label: 'Text Box', onSelect: onInsertTextBox },
    { id: 'img', label: 'Image (PNG / JPEG / SVG / WebP)…', onSelect: onInsertImage },
    { id: 'd2', label: '', divider: true },
    { id: 'rect', label: 'Rectangle', onSelect: () => onInsertShape('rect') },
    { id: 'rrect', label: 'Rounded Rectangle', onSelect: () => onInsertShape('roundRect') },
    { id: 'circle', label: 'Circle / Ellipse', onSelect: () => onInsertShape('circle') },
    { id: 'star', label: '5-Point Star', onSelect: () => onInsertShape('star5') },
    { id: 'arrow', label: 'Arrow Line', onSelect: () => onInsertLine(true, false) },
    { id: 'conn', label: 'Elbow Connector', onSelect: () => onInsertLine(true, true) },
    { id: 'free', label: 'Draw Freeform Shape', onSelect: () => onSetEditTool('freeform') },
    { id: 'd3', label: '', divider: true },
    { id: 'diag-p', label: 'Diagram: Process Flow', onSelect: () => onInsertShape('diagramProcess') },
    { id: 'diag-h', label: 'Diagram: Hierarchy', onSelect: () => onInsertShape('diagramHierarchy') },
    { id: 'diag-c', label: 'Diagram: Cycle', onSelect: () => onInsertShape('diagramCycle') },
  ];

  const formatMenuItems: MenuEntry[] = [
    { id: 'bold', label: 'Bold', disabled: !hasSelectedElements, onSelect: () => onFormatText('bold') },
    { id: 'italic', label: 'Italic', disabled: !hasSelectedElements, onSelect: () => onFormatText('italic') },
    { id: 'under', label: 'Underline', disabled: !hasSelectedElements, onSelect: () => onFormatText('underline') },
    { id: 'strike', label: 'Strikethrough', disabled: !hasSelectedElements, onSelect: () => onFormatText('strike') },
    { id: 'd1', label: '', divider: true },
    { id: 'inc', label: 'Increase Font Size (+2 pt)', disabled: !hasSelectedElements, onSelect: () => onFormatText('incSize') },
    { id: 'dec', label: 'Decrease Font Size (-2 pt)', disabled: !hasSelectedElements, onSelect: () => onFormatText('decSize') },
    { id: 'd2', label: '', divider: true },
    { id: 'al', label: 'Align Text Left', disabled: !hasSelectedElements, onSelect: () => onFormatText('left') },
    { id: 'ac', label: 'Align Text Center', disabled: !hasSelectedElements, onSelect: () => onFormatText('center') },
    { id: 'ar', label: 'Align Text Right', disabled: !hasSelectedElements, onSelect: () => onFormatText('right') },
    { id: 'd3', label: '', divider: true },
    { id: 'bul', label: 'Toggle Bulleted List', disabled: !hasSelectedElements, onSelect: () => onFormatText('bullet') },
    { id: 'num', label: 'Toggle Numbered List', disabled: !hasSelectedElements, onSelect: () => onFormatText('number') },
  ];

  const arrangeMenuItems: MenuEntry[] = [
    { id: 'grp', label: 'Group Selected', shortcut: 'Cmd+G', disabled: !canGroup, onSelect: () => onArrange('group') },
    { id: 'ungrp', label: 'Ungroup', shortcut: 'Shift+Cmd+G', disabled: !canUngroup, onSelect: () => onArrange('ungroup') },
    { id: 'd1', label: '', divider: true },
    { id: 'fwd', label: 'Bring Forward', disabled: !hasSelectedElements, onSelect: () => onArrange('forward') },
    { id: 'front', label: 'Bring to Front', disabled: !hasSelectedElements, onSelect: () => onArrange('front') },
    { id: 'bwd', label: 'Send Backward', disabled: !hasSelectedElements, onSelect: () => onArrange('backward') },
    { id: 'back', label: 'Send to Back', disabled: !hasSelectedElements, onSelect: () => onArrange('back') },
    { id: 'd2', label: '', divider: true },
    { id: 'al-l', label: 'Align Left', disabled: !hasSelectedElements, onSelect: () => onArrange('left') },
    { id: 'al-c', label: 'Align Center', disabled: !hasSelectedElements, onSelect: () => onArrange('center') },
    { id: 'al-r', label: 'Align Right', disabled: !hasSelectedElements, onSelect: () => onArrange('right') },
    { id: 'al-m', label: 'Align Middle', disabled: !hasSelectedElements, onSelect: () => onArrange('middle') },
    { id: 'dist-h', label: 'Distribute Horizontally', disabled: !canDistribute, onSelect: () => onArrange('distH') },
    { id: 'dist-v', label: 'Distribute Vertically', disabled: !canDistribute, onSelect: () => onArrange('distV') },
    { id: 'd3', label: '', divider: true },
    { id: 'lock', label: 'Lock / Unlock Selected', disabled: !hasSelectedElements, onSelect: () => onArrange('lock') },
  ];

  const viewMenuItems: MenuEntry[] = [
    { id: 'fit', label: 'Fit Slide', shortcut: 'Cmd+0', onSelect: onFitSlide },
    { id: 'fitw', label: 'Fit Width', onSelect: onFitWidth },
    { id: 'fith', label: 'Fit Height', onSelect: onFitHeight },
    { id: 'z100', label: 'Actual Size (100%)', onSelect: () => onSetZoomPercent(100) },
    { id: 'z400', label: 'Zoom 400%', onSelect: () => onSetZoomPercent(400) },
    { id: 'z1600', label: 'Zoom 1600%', onSelect: () => onSetZoomPercent(1600) },
    { id: 'z3600', label: 'Zoom 3600% (Max)', onSelect: () => onSetZoomPercent(ZOOM_PRESETS_PERCENT[ZOOM_PRESETS_PERCENT.length - 1]) },
    { id: 'd1', label: '', divider: true },
    {
      id: 'grid',
      label: 'Show Grid',
      checked: gridSettings.showGrid,
      onSelect: () => onUpdateGridSettings({ showGrid: !gridSettings.showGrid }),
    },
    {
      id: 'snapg',
      label: 'Snap to Grid',
      checked: gridSettings.snapToGrid,
      onSelect: () => onUpdateGridSettings({ snapToGrid: !gridSettings.snapToGrid }),
    },
    {
      id: 'snapo',
      label: 'Smart Alignment Guides',
      checked: gridSettings.showSmartGuides,
      onSelect: () => onUpdateGridSettings({ showSmartGuides: !gridSettings.showSmartGuides }),
    },
    {
      id: 'diag',
      label: 'Rendering Diagnostics',
      checked: gridSettings.showDiagnostics,
      onSelect: () => onUpdateGridSettings({ showDiagnostics: !gridSettings.showDiagnostics }),
    },
    { id: 'd2', label: '', divider: true },
    { id: 'theme', label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, onSelect: onToggleTheme },
  ];

  return (
    <header
      className="no-print"
      style={{
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      {/* Document Tabs + Window Title Row */}
      <div
        className="sf-drag-region"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 12px 6px 76px',
          minHeight: 38,
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div className="sf-no-drag" style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 8 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="3" width="20" height="14" rx="3" fill="#3B82F6" />
            <path d="M9 7.5L16 10L9 12.5V7.5Z" fill="#FFFFFF" />
            <path d="M7 20H17" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span style={{ fontWeight: 700, fontSize: 13, letterSpacing: '-0.01em' }}>SlideFlow Studio</span>
        </div>

        <div className="sf-no-drag sf-scroll" style={{ display: 'flex', gap: 4, flex: 1 }}>
          {openDocs.map((d) => {
            const active = activeDoc?.id === d.id;
            return (
              <div
                key={d.id}
                onClick={() => onSelectDocTab(d.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 10px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 12,
                  background: active ? 'var(--bg-elevated)' : 'transparent',
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <span>
                  {d.title}
                  {d.dirty ? ' •' : ''}
                </span>
                {openDocs.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close ${d.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseDocTab(d.id);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Mode Switcher */}
        <div
          className="sf-no-drag"
          role="group"
          aria-label="Workspace mode"
          style={{
            display: 'inline-flex',
            background: 'var(--bg-elevated)',
            padding: 2,
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
            gap: 2,
          }}
        >
          {(
            [
              { id: 'reading', label: 'Reading' },
              { id: 'presenter', label: 'Presenter' },
              { id: 'smartboard', label: 'Smart Board' },
              { id: 'edit', label: 'Edit Mode' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              className={`sf-btn ${mode === m.id ? 'sf-btn-primary' : ''}`}
              aria-pressed={mode === m.id}
              style={{ minHeight: 24, padding: '2px 10px', fontSize: 11 }}
              onClick={() => onChangeMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="sf-no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button type="button" className="sf-btn sf-icon-btn" onClick={onOpenDisplays} title="Display Manager">
            <Monitor size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`}
          >
            <SunMoon size={15} aria-hidden="true" />
          </button>
          <button type="button" className="sf-btn sf-icon-btn" onClick={onOpenSettings} title="Settings">
            <Settings size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Command & Editing Menu / Toolbar */}
      <div
        role="toolbar"
        aria-label="Primary actions and editing menus"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '5px 12px',
          flexWrap: 'wrap',
        }}
      >
        <DropdownMenu label="File" items={fileMenuItems} />
        {mode === 'edit' && (
          <>
            <DropdownMenu label="Insert" items={insertMenuItems} />
            <DropdownMenu label="Format" items={formatMenuItems} />
            <DropdownMenu label="Arrange" items={arrangeMenuItems} />
          </>
        )}
        <DropdownMenu label="View" items={viewMenuItems} />

        <span role="separator" aria-orientation="vertical" className="sf-divider-v" />

        <button type="button" className="sf-btn" onClick={onNewDeck} title="New Presentation">
          <FilePlus size={14} aria-hidden="true" />
        </button>
        <button type="button" className="sf-btn" onClick={onOpenFile} title="Open PPTX, PPSX, PPTM, PPT, or PDF">
          <FolderOpen size={14} aria-hidden="true" />
        </button>
        <button type="button" className="sf-btn" onClick={onOpenExport} title="Export PDF / PNG / JPEG">
          <Download size={14} aria-hidden="true" />
        </button>
        <button type="button" className="sf-btn sf-icon-btn" onClick={onPrint} title="Print Presentation">
          <Printer size={14} aria-hidden="true" />
        </button>

        {mode !== 'edit' && (
          <>
            <span role="separator" aria-orientation="vertical" className="sf-divider-v" />
            <button type="button" className="sf-btn sf-btn-primary" onClick={() => onChangeMode('presenter')}>
              <Play size={14} aria-hidden="true" />
              <span>Start Presenter</span>
            </button>
          </>
        )}

        {mode === 'edit' && (
          <>
            <span role="separator" aria-orientation="vertical" className="sf-divider-v" />
            <button type="button" className="sf-btn" onClick={onSave} title="Save">
              <Save size={14} aria-hidden="true" />
              <span>Save</span>
            </button>
            <button
              type="button"
              className="sf-btn sf-icon-btn"
              disabled={!canUndo}
              onClick={onUndo}
              title={undoLabel ? `Undo: ${undoLabel} (Cmd/Ctrl+Z)` : 'Undo'}
            >
              <Undo2 size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sf-btn sf-icon-btn"
              disabled={!canRedo}
              onClick={onRedo}
              title={redoLabel ? `Redo: ${redoLabel} (Cmd/Ctrl+Shift+Z)` : 'Redo'}
            >
              <Redo2 size={14} aria-hidden="true" />
            </button>

            <span role="separator" aria-orientation="vertical" className="sf-divider-v" />

            <button
              type="button"
              className="sf-btn sf-icon-btn"
              aria-pressed={editTool === 'select'}
              onClick={() => onSetEditTool('select')}
              title="Select & Transform"
            >
              <MousePointer size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sf-btn sf-icon-btn"
              aria-pressed={editTool === 'pan'}
              onClick={() => onSetEditTool('pan')}
              title="Pan Canvas (Space+Drag)"
            >
              <Hand size={14} aria-hidden="true" />
            </button>

            <span role="separator" aria-orientation="vertical" className="sf-divider-v" />

            <button type="button" className="sf-btn" onClick={onInsertTextBox} title="Insert Text Box">
              <Type size={14} aria-hidden="true" />
              <span>Text</span>
            </button>
            <button type="button" className="sf-btn" onClick={onInsertImage} title="Insert Image">
              <Image size={14} aria-hidden="true" />
              <span>Image</span>
            </button>
            <button type="button" className="sf-btn sf-icon-btn" onClick={() => onInsertShape('rect')} title="Insert Rectangle">
              <Square size={14} aria-hidden="true" />
            </button>
            <button type="button" className="sf-btn sf-icon-btn" onClick={() => onInsertShape('circle')} title="Insert Circle">
              <Circle size={14} aria-hidden="true" />
            </button>
            <button type="button" className="sf-btn sf-icon-btn" onClick={() => onInsertLine(true, false)} title="Insert Arrow">
              <ArrowRight size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sf-btn sf-icon-btn"
              aria-pressed={editTool === 'freeform'}
              onClick={() => onSetEditTool(editTool === 'freeform' ? 'select' : 'freeform')}
              title="Draw Freeform Shape"
            >
              <PenTool size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sf-btn"
              aria-pressed={gridSettings.showGrid}
              onClick={() => onUpdateGridSettings({ showGrid: !gridSettings.showGrid })}
              title="Toggle Grid"
            >
              <Grid size={14} aria-hidden="true" />
              <span>Grid</span>
            </button>
          </>
        )}

        {isPresenting && hasPendingEdits && (
          <div
            style={{
              marginLeft: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '2px 8px',
              borderRadius: 6,
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid rgba(245, 158, 11, 0.45)',
            }}
          >
            <Sparkles size={13} color="#F59E0B" aria-hidden="true" />
            <span style={{ fontSize: 11, fontWeight: 600, color: '#FBBF24' }}>Audience Live: Unpushed Edits</span>
            <button type="button" className="sf-btn" style={{ padding: '2px 8px', minHeight: 22 }} onClick={onPreviewLiveChanges}>
              Preview
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-primary"
              style={{ padding: '2px 8px', minHeight: 22 }}
              onClick={onApplyLiveChangesToAudience}
            >
              <RefreshCw size={11} aria-hidden="true" />
              <span>Push to Audience</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
