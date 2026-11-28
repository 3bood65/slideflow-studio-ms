import type { AnnotationItem, SlideFlowDocument } from './documentModel';

export interface DisplayDescriptor {
  id: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  workArea: { x: number; y: number; width: number; height: number };
  size: { width: number; height: number };
  scaleFactor: number;
  isPrimary: boolean;
  internal: boolean;
}

export type AudienceOutputState = 'normal' | 'black' | 'white' | 'frozen' | 'paused';

export interface LivePresenterState {
  isPresenting: boolean;
  documentId: string | null;
  currentSlideIndex: number;
  totalSlides: number;
  outputState: AudienceOutputState;
  showPointer: boolean;
  laserPoint: { x: number; y: number; active: boolean } | null;
  spotlightPoint: { x: number; y: number; radius: number; active: boolean } | null;
  magnifierPoint: { x: number; y: number; scale: number; radius: number; active: boolean } | null;
  audienceDisplayId: number | null;
  presenterDisplayId: number | null;
  windowedAudience: boolean;
  mirrorMode: boolean;
  audienceConnected: boolean;
  audienceViewport: { zoom: number; panX: number; panY: number };
  elapsedSeconds: number;
  countdownSeconds: number;
  timerRunning: boolean;
  hasPendingEdits: boolean;
}

export interface AudienceSyncPayload {
  document: SlideFlowDocument | null;
  annotations: Record<string, AnnotationItem[]>;
  presenterState: LivePresenterState;
}

export interface FileOpenResult {
  filePath: string;
  fileName: string;
  extension: string;
  base64: string;
  sizeBytes: number;
}

export interface SaveFileOptions {
  defaultPath?: string;
  base64: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}

export interface RecoveryEntry {
  docId: string;
  title: string;
  filePath?: string;
  savedAt: number;
  documentJson: string;
}

export interface DisplayPreferences {
  presenterDisplayId: number | null;
  audienceDisplayId: number | null;
  windowedAudience: boolean;
  mirrorMode: boolean;
}
