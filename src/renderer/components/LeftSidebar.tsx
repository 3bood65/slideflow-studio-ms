import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileInput,
  FolderPlus,
  Grid,
  List,
  Plus,
  Search,
  Star,
  Trash2,
  ArrowRightLeft,
} from 'lucide-react';
import type {
  AnnotationItem,
  AppMode,
  SlideFlowDocument,
  SlideLayoutKind,
} from '@shared/documentModel';
import { SlideRenderer } from '@engine/renderer/slideRenderer';
import { searchPresentation } from '@engine/document/searchEngine';
import { SlideThumbnail } from './SlideThumbnail';

interface LeftSidebarProps {
  doc: SlideFlowDocument;
  otherOpenDocs: SlideFlowDocument[];
  mode: AppMode;
  renderer: SlideRenderer;
  activeSlideIndex: number;
  selectedSlideIds: string[];
  annotationsBySlide: Record<string, AnnotationItem[]>;
  onSelectSlide: (index: number, multiMode?: 'single' | 'toggle' | 'range') => void;
  onAddSlide: (layout: SlideLayoutKind) => void;
  onDeleteSlides: (slideIds: string[]) => void;
  onDuplicateSlides: (slideIds: string[]) => void;
  onReorderSlides: (movingIds: string[], targetIndex: number) => void;
  onToggleHideSlides: (slideIds: string[], hidden: boolean) => void;
  onCopySlides: (slideIds: string[]) => void;
  onPasteSlides: () => void;
  canPasteSlides: boolean;
  onMoveSlidesToDoc: (slideIds: string[], targetDocId: string) => void;
  onImportSlidesPrompt: () => void;
  onCreateSection: (name: string, slideIds: string[]) => void;
  onRenameSlide: (slideId: string, title: string) => void;
  onToggleBookmark: (slideId: string) => void;
  onToggleFavorite: (slideId: string) => void;
  width: number;
}

type LeftTab = 'slides' | 'sorter' | 'search' | 'outline';

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  doc,
  otherOpenDocs,
  mode,
  renderer,
  activeSlideIndex,
  selectedSlideIds,
  annotationsBySlide,
  onSelectSlide,
  onAddSlide,
  onDeleteSlides,
  onDuplicateSlides,
  onReorderSlides,
  onToggleHideSlides,
  onCopySlides,
  onPasteSlides,
  canPasteSlides,
  onMoveSlidesToDoc,
  onImportSlidesPrompt,
  onCreateSection,
  onRenameSlide,
  onToggleBookmark,
  onToggleFavorite,
  width,
}) => {
  const [tab, setTab] = useState<LeftTab>('slides');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'all' | 'current'>('all');
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [sectionNameInput, setSectionNameInput] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [moveTargetDocId, setMoveTargetDocId] = useState<string>('');
  const [renamingSlideId, setRenamingSlideId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; slideId: string; idx: number } | null>(null);

  const isEdit = mode === 'edit';

  const searchHits = useMemo(
    () =>
      searchPresentation(
        doc,
        searchQuery,
        searchScope === 'current' ? activeSlideIndex : undefined
      ),
    [doc, searchQuery, searchScope, activeSlideIndex]
  );

  const handleSlideClick = (idx: number, e: React.MouseEvent) => {
    if (e.shiftKey) onSelectSlide(idx, 'range');
    else if (e.metaKey || e.ctrlKey) onSelectSlide(idx, 'toggle');
    else onSelectSlide(idx, 'single');
  };

  const renderSectionHeader = (sectionId?: string) => {
    if (!sectionId) return null;
    const sec = doc.sections.find((s) => s.id === sectionId);
    if (!sec) return null;
    const collapsed = Boolean(collapsedSections[sec.id]);
    return (
      <button
        type="button"
        onClick={() => setCollapsedSections((prev) => ({ ...prev, [sec.id]: !collapsed }))}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 8px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 6,
          fontSize: 11,
          fontWeight: 600,
          color: 'var(--text-secondary)',
          cursor: 'pointer',
          marginBottom: 4,
        }}
      >
        {collapsed ? <ChevronRight size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
        <span>{sec.name}</span>
      </button>
    );
  };

  let lastSectionSeen: string | undefined;

  return (
    <aside
      aria-label="Slide navigation and sorter"
      style={{
        width,
        minWidth: 210,
        maxWidth: 420,
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        flexShrink: 0,
      }}
    >
      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Sidebar views"
        style={{
          display: 'flex',
          gap: 2,
          padding: '6px 8px',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'slides'}
          className={`sf-btn ${tab === 'slides' ? 'active' : ''}`}
          style={{ flex: 1, padding: '4px 6px' }}
          onClick={() => setTab('slides')}
          title="Slide Thumbnails"
        >
          <List size={14} aria-hidden="true" />
          <span>Slides</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sorter'}
          className={`sf-btn ${tab === 'sorter' ? 'active' : ''}`}
          style={{ flex: 1, padding: '4px 6px' }}
          onClick={() => setTab('sorter')}
          title="Slide Sorter"
        >
          <Grid size={14} aria-hidden="true" />
          <span>Sorter</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'search'}
          className={`sf-btn ${tab === 'search' ? 'active' : ''}`}
          style={{ flex: 1, padding: '4px 6px' }}
          onClick={() => setTab('search')}
          title="Search Text"
        >
          <Search size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'outline'}
          className={`sf-btn ${tab === 'outline' ? 'active' : ''}`}
          style={{ flex: 1, padding: '4px 6px' }}
          onClick={() => setTab('outline')}
          title="Outline, Bookmarks & Sections"
        >
          <Bookmark size={14} aria-hidden="true" />
        </button>
      </div>

      {/* Edit Mode Slide Actions Toolbar */}
      {isEdit && (tab === 'slides' || tab === 'sorter') && (
        <div
          role="toolbar"
          aria-label="Slide management actions"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            padding: '6px 8px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
          }}
        >
          <button
            type="button"
            className="sf-btn sf-btn-primary"
            onClick={() => onAddSlide('titleAndContent')}
            title="Add Slide"
          >
            <Plus size={13} aria-hidden="true" />
            <span>Add</span>
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn"
            onClick={() => onDuplicateSlides(selectedSlideIds)}
            title="Duplicate Selected Slide(s)"
            aria-label="Duplicate selected slides"
          >
            <Copy size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn"
            onClick={() => {
              const allHidden = doc.slides
                .filter((s) => selectedSlideIds.includes(s.id))
                .every((s) => s.hidden);
              onToggleHideSlides(selectedSlideIds, !allHidden);
            }}
            title="Hide / Unhide Slide(s)"
            aria-label="Toggle hide slide"
          >
            {doc.slides[activeSlideIndex]?.hidden ? (
              <Eye size={13} aria-hidden="true" />
            ) : (
              <EyeOff size={13} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn"
            onClick={() => onCopySlides(selectedSlideIds)}
            title="Copy Slide(s)"
            aria-label="Copy selected slides"
          >
            <span style={{ fontSize: 10, fontWeight: 700 }}>CP</span>
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn"
            disabled={!canPasteSlides}
            onClick={onPasteSlides}
            title="Paste Copied Slide(s)"
            aria-label="Paste slides"
          >
            <span style={{ fontSize: 10, fontWeight: 700 }}>PS</span>
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn"
            onClick={onImportSlidesPrompt}
            title="Import Slides from Another PPTX"
            aria-label="Import slides"
          >
            <FileInput size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sf-btn sf-icon-btn sf-btn-danger"
            onClick={() => onDeleteSlides(selectedSlideIds)}
            title="Delete Selected Slide(s)"
            aria-label="Delete selected slides"
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="sf-scroll" style={{ flex: 1, padding: 8 }}>
        {(tab === 'slides' || tab === 'sorter') && (
          <div
            style={
              tab === 'sorter'
                ? {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 8,
                  }
                : { display: 'flex', flexDirection: 'column', gap: 8 }
            }
          >
            {doc.slides.map((slide, idx) => {
              const isSelected = selectedSlideIds.includes(slide.id);
              const isActive = idx === activeSlideIndex;
              const isBookmarked = doc.bookmarks.includes(slide.id);
              const isFavorite = doc.favorites.includes(slide.id);
              const thumbW = tab === 'sorter' ? Math.max(82, Math.floor((width - 44) / 2)) : Math.max(120, width - 54);

              const showSecHeader =
                tab === 'slides' && slide.sectionId && slide.sectionId !== lastSectionSeen;
              if (slide.sectionId) lastSectionSeen = slide.sectionId;
              const isCollapsed =
                tab === 'slides' && slide.sectionId && collapsedSections[slide.sectionId] && !isActive;

              return (
                <React.Fragment key={slide.id}>
                  {showSecHeader && renderSectionHeader(slide.sectionId)}
                  {!isCollapsed && (
                    <div
                      draggable={isEdit}
                      onDragStart={(e) => {
                        if (!isEdit) return;
                        const moving = selectedSlideIds.includes(slide.id) ? selectedSlideIds : [slide.id];
                        setDraggedIds(moving);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', moving.join(','));
                      }}
                      onDragOver={(e) => {
                        if (!isEdit || draggedIds.length === 0) return;
                        e.preventDefault();
                        setDropTargetIndex(idx);
                      }}
                      onDragLeave={() => {
                        if (dropTargetIndex === idx) setDropTargetIndex(null);
                      }}
                      onDrop={(e) => {
                        if (!isEdit) return;
                        e.preventDefault();
                        setDropTargetIndex(null);
                        if (draggedIds.length > 0) {
                          onReorderSlides(draggedIds, idx);
                        }
                        setDraggedIds([]);
                      }}
                      onClick={(e) => {
                        setContextMenu(null);
                        handleSlideClick(idx, e);
                      }}
                      onContextMenu={(e) => {
                        if (!isEdit) return;
                        e.preventDefault();
                        if (!selectedSlideIds.includes(slide.id)) onSelectSlide(idx, 'single');
                        setContextMenu({ x: e.clientX, y: e.clientY, slideId: slide.id, idx });
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        padding: 6,
                        borderRadius: 8,
                        cursor: 'pointer',
                        opacity: slide.hidden ? 0.48 : 1,
                        border: isActive
                          ? '2px solid var(--accent-primary)'
                          : isSelected
                          ? '2px solid var(--accent-cyan)'
                          : dropTargetIndex === idx
                          ? '2px dashed var(--accent-amber)'
                          : '1px solid var(--border-subtle)',
                        background: isActive ? 'var(--bg-active)' : 'var(--bg-elevated)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
                        <span style={{ fontWeight: 700, color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                          {idx + 1}
                          {slide.hidden ? ' (Hidden)' : ''}
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="sf-btn sf-icon-btn"
                            style={{ minWidth: 20, minHeight: 20, padding: 2 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleBookmark(slide.id);
                            }}
                            title="Bookmark slide"
                            aria-label={`Bookmark slide ${idx + 1}`}
                          >
                            <Bookmark
                              size={11}
                              fill={isBookmarked ? '#3B82F6' : 'none'}
                              color={isBookmarked ? '#3B82F6' : 'currentColor'}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            className="sf-btn sf-icon-btn"
                            style={{ minWidth: 20, minHeight: 20, padding: 2 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(slide.id);
                            }}
                            title="Favorite slide"
                            aria-label={`Favorite slide ${idx + 1}`}
                          >
                            <Star
                              size={11}
                              fill={isFavorite ? '#F59E0B' : 'none'}
                              color={isFavorite ? '#F59E0B' : 'currentColor'}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                      <SlideThumbnail
                        doc={doc}
                        slide={slide}
                        renderer={renderer}
                        width={thumbW}
                        annotations={annotationsBySlide[slide.id]}
                      />
                      {renamingSlideId === slide.id ? (
                        <input
                          autoFocus
                          className="sf-input"
                          style={{ fontSize: 11, minHeight: 22, padding: '1px 4px' }}
                          value={renameValue}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={() => {
                            onRenameSlide(slide.id, renameValue);
                            setRenamingSlideId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onRenameSlide(slide.id, renameValue);
                              setRenamingSlideId(null);
                            } else if (e.key === 'Escape') {
                              setRenamingSlideId(null);
                            }
                          }}
                        />
                      ) : (
                        <span
                          onDoubleClick={(e) => {
                            if (!isEdit) return;
                            e.stopPropagation();
                            setRenamingSlideId(slide.id);
                            setRenameValue(slide.title);
                          }}
                          title={isEdit ? 'Double-click to rename slide' : slide.title}
                          style={{
                            fontSize: 11,
                            color: 'var(--text-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {slide.title}
                        </span>
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {tab === 'search' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="search"
              className="sf-input"
              placeholder="Search slides & speaker notes…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search presentation text"
            />
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className={`sf-btn ${searchScope === 'all' ? 'active' : ''}`}
                onClick={() => setSearchScope('all')}
                style={{ flex: 1 }}
              >
                All Slides
              </button>
              <button
                type="button"
                className={`sf-btn ${searchScope === 'current' ? 'active' : ''}`}
                onClick={() => setSearchScope('current')}
                style={{ flex: 1 }}
              >
                Current Slide
              </button>
            </div>
            {searchQuery.trim() && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {searchHits.length} match{searchHits.length === 1 ? '' : 'es'}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {searchHits.map((hit, i) => (
                <button
                  key={`${hit.slideId}-${i}`}
                  type="button"
                  onClick={() => onSelectSlide(hit.slideIndex, 'single')}
                  style={{
                    textAlign: 'left',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 6,
                    padding: 8,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-primary)' }}>
                    Slide {hit.slideIndex + 1} · {hit.slideTitle}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>{hit.snippet}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'outline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {isEdit && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, background: 'var(--bg-elevated)', borderRadius: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>CREATE SECTION</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    className="sf-input"
                    placeholder="Section name…"
                    value={sectionNameInput}
                    onChange={(e) => setSectionNameInput(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    className="sf-btn sf-btn-primary"
                    onClick={() => {
                      onCreateSection(sectionNameInput || 'Section', selectedSlideIds);
                      setSectionNameInput('');
                    }}
                    title="Assign selected slides to new section"
                  >
                    <FolderPlus size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {isEdit && otherOpenDocs.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, background: 'var(--bg-elevated)', borderRadius: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                  MOVE SLIDES TO PRESENTATION
                </span>
                <select
                  className="sf-select"
                  value={moveTargetDocId}
                  onChange={(e) => setMoveTargetDocId(e.target.value)}
                >
                  <option value="">Choose open deck…</option>
                  {otherOpenDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="sf-btn sf-btn-outline"
                  disabled={!moveTargetDocId}
                  onClick={() => {
                    if (moveTargetDocId) onMoveSlidesToDoc(selectedSlideIds, moveTargetDocId);
                  }}
                >
                  <ArrowRightLeft size={13} aria-hidden="true" />
                  <span>Move {selectedSlideIds.length} Slide(s)</span>
                </button>
              </div>
            )}

            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                BOOKMARKS & FAVORITES
              </div>
              {doc.slides
                .filter((s) => doc.bookmarks.includes(s.id) || doc.favorites.includes(s.id))
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSlide(s.index, 'single')}
                    className="sf-btn"
                    style={{ width: '100%', justifyContent: 'space-between', marginBottom: 2 }}
                  >
                    <span>
                      {s.index + 1}. {s.title}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      {doc.bookmarks.includes(s.id) ? 'BM' : ''} {doc.favorites.includes(s.id) ? '★' : ''}
                    </span>
                  </button>
                ))}
            </div>

            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                PRESENTATION OUTLINE
              </div>
              {doc.slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSlide(idx, 'single')}
                  className={`sf-btn ${idx === activeSlideIndex ? 'active' : ''}`}
                  style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 2 }}
                >
                  <span style={{ color: 'var(--text-muted)', width: 22, textAlign: 'left' }}>{idx + 1}.</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {contextMenu && (
        <div
          role="menu"
          aria-label="Slide actions"
          onMouseLeave={() => setContextMenu(null)}
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            minWidth: 170,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            padding: 4,
            boxShadow: 'var(--shadow-md)',
            zIndex: 90,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <button
            type="button"
            role="menuitem"
            className="sf-btn"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              onAddSlide('titleAndContent');
              setContextMenu(null);
            }}
          >
            Add Slide After
          </button>
          <button
            type="button"
            role="menuitem"
            className="sf-btn"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              onDuplicateSlides(selectedSlideIds);
              setContextMenu(null);
            }}
          >
            Duplicate Slide(s)
          </button>
          <button
            type="button"
            role="menuitem"
            className="sf-btn"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              const target = doc.slides[contextMenu.idx];
              if (target) {
                setRenamingSlideId(target.id);
                setRenameValue(target.title);
              }
              setContextMenu(null);
            }}
          >
            Rename Slide
          </button>
          <button
            type="button"
            role="menuitem"
            className="sf-btn"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              const allHidden = doc.slides
                .filter((s) => selectedSlideIds.includes(s.id))
                .every((s) => s.hidden);
              onToggleHideSlides(selectedSlideIds, !allHidden);
              setContextMenu(null);
            }}
          >
            Hide / Show Slide
          </button>
          <button
            type="button"
            role="menuitem"
            className="sf-btn"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              onCopySlides(selectedSlideIds);
              setContextMenu(null);
            }}
          >
            Copy Slide(s)
          </button>
          {canPasteSlides && (
            <button
              type="button"
              role="menuitem"
              className="sf-btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                onPasteSlides();
                setContextMenu(null);
              }}
            >
              Paste Slide(s)
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="sf-btn sf-btn-danger"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              onDeleteSlides(selectedSlideIds);
              setContextMenu(null);
            }}
          >
            Delete Slide(s)
          </button>
        </div>
      )}
    </aside>
  );
};
