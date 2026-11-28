import type { AnnotationItem, AnnotationPoint, AnnotationTool } from '@shared/documentModel';
import { makeId } from '@engine/document/documentFactory';

export interface AnnotationToolSettings {
  tool: AnnotationTool;
  color: string;
  thickness: number; // pt
  opacity: number; // 0..1
  temporary: boolean;
  spotlightRadius: number;
  magnifierScale: number;
  magnifierRadius: number;
}

export const DEFAULT_ANNOTATION_SETTINGS: AnnotationToolSettings = {
  tool: 'none',
  color: '#EF4444',
  thickness: 3.5,
  opacity: 0.92,
  temporary: false,
  spotlightRadius: 96,
  magnifierScale: 2.5,
  magnifierRadius: 88,
};

interface AnnotationSnapshot {
  slideId: string;
  items: AnnotationItem[];
}

export class AnnotationStore {
  private bySlide: Record<string, AnnotationItem[]> = {};
  private undoStack: AnnotationSnapshot[] = [];
  private redoStack: AnnotationSnapshot[] = [];

  public getAll(): Record<string, AnnotationItem[]> {
    return this.bySlide;
  }

  public getForSlide(slideId: string): AnnotationItem[] {
    return this.bySlide[slideId] ?? [];
  }

  public addItem(item: AnnotationItem): void {
    this.pushUndo(item.slideId);
    const list = this.bySlide[item.slideId] ? [...this.bySlide[item.slideId]] : [];
    list.push(item);
    this.bySlide = { ...this.bySlide, [item.slideId]: list };
  }

  public eraseAtPoint(slideId: string, pt: AnnotationPoint, radiusPt = 14): boolean {
    const existing = this.bySlide[slideId];
    if (!existing || existing.length === 0) return false;
    const kept = existing.filter((item) => !this.hitTestAnnotation(item, pt, radiusPt));
    if (kept.length === existing.length) return false;
    this.pushUndo(slideId);
    this.bySlide = { ...this.bySlide, [slideId]: kept };
    return true;
  }

  public clearSlide(slideId: string): void {
    if (!this.bySlide[slideId] || this.bySlide[slideId].length === 0) return;
    this.pushUndo(slideId);
    this.bySlide = { ...this.bySlide, [slideId]: [] };
  }

  public pruneExpiredTemporary(maxAgeMs = 5000): boolean {
    const now = Date.now();
    let changed = false;
    const next: Record<string, AnnotationItem[]> = {};
    for (const [sid, list] of Object.entries(this.bySlide)) {
      const filtered = list.filter((it) => !it.temporary || now - it.createdAt < maxAgeMs);
      if (filtered.length !== list.length) changed = true;
      next[sid] = filtered;
    }
    if (changed) this.bySlide = next;
    return changed;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(): void {
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.redoStack.push({
      slideId: snap.slideId,
      items: structuredClone(this.bySlide[snap.slideId] ?? []),
    });
    this.bySlide = { ...this.bySlide, [snap.slideId]: snap.items };
  }

  public redo(): void {
    const snap = this.redoStack.pop();
    if (!snap) return;
    this.undoStack.push({
      slideId: snap.slideId,
      items: structuredClone(this.bySlide[snap.slideId] ?? []),
    });
    this.bySlide = { ...this.bySlide, [snap.slideId]: snap.items };
  }

  private pushUndo(slideId: string): void {
    this.undoStack.push({
      slideId,
      items: structuredClone(this.bySlide[slideId] ?? []),
    });
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack = [];
  }

  private hitTestAnnotation(item: AnnotationItem, pt: AnnotationPoint, radius: number): boolean {
    const r = Math.max(radius, item.thickness);
    for (const p of item.points) {
      if (Math.hypot(p.x - pt.x, p.y - pt.y) <= r) return true;
    }
    if (item.points.length >= 2) {
      for (let i = 1; i < item.points.length; i++) {
        const a = item.points[i - 1];
        const b = item.points[i];
        if (pointToSegmentDistance(pt, a, b) <= r) return true;
      }
    }
    return false;
  }
}

function pointToSegmentDistance(p: AnnotationPoint, a: AnnotationPoint, b: AnnotationPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function createAnnotationItem(
  slideId: string,
  kind: AnnotationItem['kind'],
  settings: AnnotationToolSettings,
  points: AnnotationPoint[],
  text?: string
): AnnotationItem {
  return {
    id: makeId('ann'),
    slideId,
    kind,
    color: settings.color,
    thickness: kind === 'highlighter' ? Math.max(12, settings.thickness * 3.5) : settings.thickness,
    opacity: kind === 'highlighter' ? Math.min(0.45, settings.opacity) : settings.opacity,
    temporary: settings.temporary,
    points,
    text,
    createdAt: Date.now(),
  };
}
