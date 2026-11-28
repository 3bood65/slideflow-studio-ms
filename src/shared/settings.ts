import type { DisplayPreferences } from './ipc';

export type ThemeMode = 'dark' | 'light';

export interface SmartBoardSettings {
  touchSensitivity: number; // 0.5 .. 2.0
  touchLock: boolean;
  tapToAdvance: boolean;
  swipeNavigation: boolean;
  twoFingerPinchZoom: boolean;
  toolbarScale: 'standard' | 'large' | 'xl';
  stylusPressureEnabled: boolean;
}

export interface EditorGridSettings {
  showGrid: boolean;
  snapToGrid: boolean;
  snapToObjects: boolean;
  showSmartGuides: boolean;
  gridSizePt: number;
  showRulers: boolean;
  showDiagnostics: boolean;
}

export interface RecentFileEntry {
  filePath: string;
  title: string;
  openedAt: number;
  lastSlideIndex: number;
}

export interface AppSettings {
  theme: ThemeMode;
  autosaveEnabled: boolean;
  autosaveIntervalSec: number;
  smartBoard: SmartBoardSettings;
  grid: EditorGridSettings;
  displays: DisplayPreferences;
  recentFiles: RecentFileEntry[];
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  autosaveEnabled: true,
  autosaveIntervalSec: 30,
  smartBoard: {
    touchSensitivity: 1.0,
    touchLock: false,
    tapToAdvance: true,
    swipeNavigation: true,
    twoFingerPinchZoom: true,
    toolbarScale: 'large',
    stylusPressureEnabled: true,
  },
  grid: {
    showGrid: false,
    snapToGrid: true,
    snapToObjects: true,
    showSmartGuides: true,
    gridSizePt: 12,
    showRulers: true,
    showDiagnostics: false,
  },
  displays: {
    presenterDisplayId: null,
    audienceDisplayId: null,
    windowedAudience: false,
    mirrorMode: false,
  },
  recentFiles: [],
};
