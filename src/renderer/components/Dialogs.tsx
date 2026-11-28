import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Monitor, RotateCcw, X } from 'lucide-react';
import type { CompatibilityWarning, SlideFlowDocument } from '@shared/documentModel';
import type { DisplayDescriptor, DisplayPreferences, RecoveryEntry } from '@shared/ipc';
import type { AppSettings } from '@shared/settings';

/* 1. EXPORT DIALOG */
interface ExportDialogProps {
  open: boolean;
  doc: SlideFlowDocument;
  activeSlideIndex: number;
  selectedSlideIndices: number[];
  onClose: () => void;
  onExecuteExport: (opts: {
    format: 'pdf' | 'png' | 'jpeg';
    scope: 'all' | 'current' | 'selected';
    scaleFactor: number;
    includeAnnotations: boolean;
  }) => Promise<void>;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  open,
  doc,
  activeSlideIndex,
  selectedSlideIndices,
  onClose,
  onExecuteExport,
}) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [format, setFormat] = useState<'pdf' | 'png' | 'jpeg'>('pdf');
  const [scope, setScope] = useState<'all' | 'current' | 'selected'>('all');
  const [scaleFactor, setScaleFactor] = useState(2);
  const [includeAnnotations, setIncludeAnnotations] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog ref={ref} className="sf-dialog" aria-labelledby="export-title" onClose={onClose}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="export-title" style={{ margin: 0, fontSize: 17 }}>
            Export Presentation
          </h1>
          <button type="button" className="sf-btn sf-icon-btn" onClick={onClose} aria-label="Close export dialog">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Format</span>
          <select className="sf-select" value={format} onChange={(e) => setFormat(e.target.value as any)}>
            <option value="pdf">PDF Document (.pdf)</option>
            <option value="png">PNG High-Resolution Image(s) (.png)</option>
            <option value="jpeg">JPEG Image(s) (.jpg)</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Slides to Export</span>
          <select className="sf-select" value={scope} onChange={(e) => setScope(e.target.value as any)}>
            <option value="all">All Slides ({doc.slides.length})</option>
            <option value="current">Current Slide Only (Slide {activeSlideIndex + 1})</option>
            <option value="selected">Selected Slides ({Math.max(1, selectedSlideIndices.length)})</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Resolution Quality</span>
          <select className="sf-select" value={scaleFactor} onChange={(e) => setScaleFactor(Number(e.target.value))}>
            <option value={1}>1x Standard ({Math.round(doc.slideWidth)} × {Math.round(doc.slideHeight)} px)</option>
            <option value={2}>2x Retina / HD ({Math.round(doc.slideWidth * 2)} × {Math.round(doc.slideHeight * 2)} px)</option>
            <option value={3}>3x High Print ({Math.round(doc.slideWidth * 3)} × {Math.round(doc.slideHeight * 3)} px)</option>
            <option value={4}>4x Ultra 4K ({Math.round(doc.slideWidth * 4)} × {Math.round(doc.slideHeight * 4)} px)</option>
          </select>
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={includeAnnotations}
            onChange={(e) => setIncludeAnnotations(e.target.checked)}
          />
          <span>Include live annotations on exported slides</span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" className="sf-btn sf-btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="sf-btn sf-btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onExecuteExport({ format, scope, scaleFactor, includeAnnotations });
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>
    </dialog>
  );
};

/* 2. DISPLAY MANAGER DIALOG */
interface DisplayDialogProps {
  open: boolean;
  displays: DisplayDescriptor[];
  prefs: DisplayPreferences;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<DisplayPreferences>) => void;
}

export const DisplayManagerDialog: React.FC<DisplayDialogProps> = ({
  open,
  displays,
  prefs,
  onClose,
  onUpdatePrefs,
}) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog ref={ref} className="sf-dialog" aria-labelledby="disp-title" onClose={onClose}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="disp-title" style={{ margin: 0, fontSize: 17 }}>
            Multi-Display Engine
          </h1>
          <button type="button" className="sf-btn sf-icon-btn" onClick={onClose} aria-label="Close display manager">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {displays.map((d) => (
            <div
              key={d.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 10,
                background: 'var(--bg-elevated)',
                borderRadius: 8,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Monitor size={18} aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {d.label} {d.isPrimary ? '(Primary)' : '(External)'}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {d.size.width} × {d.size.height} · Scale {d.scaleFactor}x
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={`sf-btn ${prefs.presenterDisplayId === d.id ? 'sf-btn-primary' : 'sf-btn-outline'}`}
                  onClick={() => onUpdatePrefs({ presenterDisplayId: d.id })}
                >
                  Presenter
                </button>
                <button
                  type="button"
                  className={`sf-btn ${prefs.audienceDisplayId === d.id ? 'sf-btn-primary' : 'sf-btn-outline'}`}
                  onClick={() => onUpdatePrefs({ audienceDisplayId: d.id })}
                >
                  Audience
                </button>
              </div>
            </div>
          ))}
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={prefs.windowedAudience}
            onChange={(e) => onUpdatePrefs({ windowedAudience: e.target.checked })}
          />
          <span>Use windowed audience output instead of full-screen</span>
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={prefs.mirrorMode}
            onChange={(e) => onUpdatePrefs({ mirrorMode: e.target.checked })}
          />
          <span>Mirror presenter zoom/pan onto audience display</span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="sf-btn sf-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
};

/* 3. SETTINGS DIALOG */
interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onUpdateSettings: (next: AppSettings) => void;
}

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  settings,
  onClose,
  onUpdateSettings,
}) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog ref={ref} className="sf-dialog" aria-labelledby="settings-title" onClose={onClose}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="settings-title" style={{ margin: 0, fontSize: 17 }}>
            SlideFlow Studio Settings
          </h1>
          <button type="button" className="sf-btn sf-icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>SMART BOARD & TOUCH</span>
          <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Touch Sensitivity ({settings.smartBoard.touchSensitivity.toFixed(1)}x)</span>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={settings.smartBoard.touchSensitivity}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  smartBoard: { ...settings.smartBoard, touchSensitivity: Number(e.target.value) },
                })
              }
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.smartBoard.tapToAdvance}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  smartBoard: { ...settings.smartBoard, tapToAdvance: e.target.checked },
                })
              }
            />
            <span>Tap to advance in Smart Board mode</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.smartBoard.swipeNavigation}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  smartBoard: { ...settings.smartBoard, swipeNavigation: e.target.checked },
                })
              }
            />
            <span>Single-finger swipe slide navigation</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.smartBoard.stylusPressureEnabled}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  smartBoard: { ...settings.smartBoard, stylusPressureEnabled: e.target.checked },
                })
              }
            />
            <span>Stylus pressure-sensitive ink thickness</span>
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
            <span>Smart Board Toolbar Scale</span>
            <select
              className="sf-select"
              value={settings.smartBoard.toolbarScale}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  smartBoard: { ...settings.smartBoard, toolbarScale: e.target.value as any },
                })
              }
            >
              <option value="standard">Standard</option>
              <option value="large">Large (44px)</option>
              <option value="xl">Extra Large (52px)</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>EDITOR SNAP, GRID & DIAGNOSTICS</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.grid.snapToGrid}
              onChange={(e) =>
                onUpdateSettings({ ...settings, grid: { ...settings.grid, snapToGrid: e.target.checked } })
              }
            />
            <span>Snap to grid ({settings.grid.gridSizePt} pt)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.grid.snapToObjects}
              onChange={(e) =>
                onUpdateSettings({ ...settings, grid: { ...settings.grid, snapToObjects: e.target.checked } })
              }
            />
            <span>Snap to objects & smart alignment guides</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.grid.showDiagnostics}
              onChange={(e) =>
                onUpdateSettings({ ...settings, grid: { ...settings.grid, showDiagnostics: e.target.checked } })
              }
            />
            <span>Show live rendering diagnostics in status bar</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={settings.autosaveEnabled}
              onChange={(e) => onUpdateSettings({ ...settings, autosaveEnabled: e.target.checked })}
            />
            <span>Enable automatic crash recovery snapshots</span>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="sf-btn sf-btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
};

/* 4. WARNINGS & RECOVERY DIALOGS */
export const WarningsDialog: React.FC<{
  open: boolean;
  warnings: CompatibilityWarning[];
  onClose: () => void;
}> = ({ open, warnings, onClose }) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog ref={ref} className="sf-dialog" aria-labelledby="warn-title" onClose={onClose}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="warn-title" style={{ margin: 0, fontSize: 17 }}>
            Compatibility & Safety Report
          </h1>
          <button type="button" className="sf-btn sf-icon-btn" onClick={onClose} aria-label="Close warnings">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {warnings.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#34D399' }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>No compatibility issues detected.</span>
          </div>
        ) : (
          <div className="sf-scroll" style={{ maxHeight: 320, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {warnings.map((w, idx) => (
              <div
                key={idx}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                }}
              >
                <AlertTriangle size={16} color={w.severity === 'warning' ? '#F59E0B' : '#38BDF8'} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>{w.code}</div>
                  <div style={{ fontSize: 12 }}>{w.message}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="sf-btn sf-btn-primary" onClick={onClose}>
            OK
          </button>
        </div>
      </div>
    </dialog>
  );
};

export const RecoveryDialog: React.FC<{
  entries: RecoveryEntry[];
  onRestore: (entry: RecoveryEntry) => void;
  onDiscardAll: () => void;
}> = ({ entries, onRestore, onDiscardAll }) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  const open = entries.length > 0;
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  if (!open) return null;

  return (
    <dialog ref={ref} className="sf-dialog" aria-labelledby="rec-title">
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 id="rec-title" style={{ margin: 0, fontSize: 17 }}>
          Recover Unsaved Session?
        </h1>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
          SlideFlow Studio found unsaved recovery snapshots from a previous session.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {entries.map((entry) => (
            <div
              key={entry.docId}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 10,
                background: 'var(--bg-elevated)',
                borderRadius: 8,
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>{entry.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Saved {new Date(entry.savedAt).toLocaleString()}
                </div>
              </div>
              <button type="button" className="sf-btn sf-btn-primary" onClick={() => onRestore(entry)}>
                <RotateCcw size={13} aria-hidden="true" />
                <span>Recover</span>
              </button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="sf-btn sf-btn-outline" onClick={onDiscardAll}>
            Discard Snapshots
          </button>
        </div>
      </div>
    </dialog>
  );
};
