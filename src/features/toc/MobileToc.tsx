import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TocItem } from "~/server/parser";
import { scrollToHeading } from "./useActiveHeading";
import { groupItems } from "./mobileTocGroups";
import { MobileTocList } from "./MobileTocList";
import { prefersReducedMotion, useSheetDrag } from "./useSheetDrag";
import styles from "./MobileToc.module.css";

const isModifiedClick = (event: React.MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export function MobileToc({ items, activeId }: { items: TocItem[]; activeId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const pendingSelectRef = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Height to hold while filtering, captured before the first keystroke.
  const [searchHeight, setSearchHeight] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const groups = useMemo(() => groupItems(items), [items]);
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? items.filter((item) => item.level > 1 && item.text.toLowerCase().includes(normalizedQuery))
    : null;

  const scrollActiveIntoView = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    if (!activeId) {
      list.scrollTop = 0;
      return;
    }

    const active = list.querySelector<HTMLElement>(`[data-heading-id="${CSS.escape(activeId)}"]`);
    if (!active) {
      // The current section (for example the page title) is not shown in the
      // mobile list, so start from the top instead of keeping a stale scroll.
      list.scrollTop = 0;
      return;
    }

    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    list.scrollTop += activeRect.top - listRect.top - list.clientHeight / 2 + activeRect.height / 2;
  }, [activeId]);

  const openSheet = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    // Make the dialog itself the initial focus target so the browser does not
    // scroll a control into view when the sheet opens.
    dialog.setAttribute("autofocus", "");
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    drag.playOpening();
    setQuery("");
    setSearchHeight(null);
    setOpen(true);
  };

  const closeSheet = () => {
    drag.reset();
    setSearchHeight(null);
    dialogRef.current?.close();
    setOpen(false);
  };

  const drag = useSheetDrag(sheetRef, closeSheet);
  const { cancelAnimation } = drag;

  const selectHeading = (id: string) => {
    pendingSelectRef.current = id;
    closeSheet();
  };

  const selectFromLink = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    if (isModifiedClick(event)) return;
    // The modal owns scrolling: close it, then scroll once the lock is released.
    event.preventDefault();
    selectHeading(id);
  };

  const toggleGroup = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Lock the page while the sheet is open.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    // Hiding the scrollbar must not change the page width.
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;

    return () => {
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [open]);

  useEffect(() => {
    return () => cancelAnimation();
  }, [cancelAnimation]);

  // Close the sheet if the viewport grows into the desktop layout.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 769px)");
    const onChange = () => {
      if (media.matches) dialogRef.current?.close();
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // Expand the group that contains the current section.
  useEffect(() => {
    if (!open || !activeId) return;
    const group = groups.find(
      (candidate) =>
        candidate.item.id === activeId || candidate.children.some((child) => child.id === activeId),
    );
    if (!group?.children.length) return;

    setExpanded((previous) => {
      if (previous.has(group.item.id)) return previous;
      const next = new Set(previous);
      next.add(group.item.id);
      return next;
    });

    // Wait for the expansion to render before scrolling.
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(scrollActiveIntoView);
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [open, activeId, groups, scrollActiveIntoView]);

  // Scroll the current section into view inside the sheet.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(scrollActiveIntoView);
    return () => window.cancelAnimationFrame(frame);
  }, [open, scrollActiveIntoView]);

  // Scroll after the sheet has closed and the body scroll lock is released.
  useEffect(() => {
    if (open) return;
    const id = pendingSelectRef.current;
    if (!id) return;
    pendingSelectRef.current = null;
    scrollToHeading(id);
  }, [open]);

  const scrollToTop = () => {
    closeSheet();
    window.history.pushState(null, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        onClick={openSheet}
        aria-haspopup="dialog"
        aria-controls="mobile-toc"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M3 4h10M3 8h10M3 12h6" strokeLinecap="round" />
        </svg>
        Contents
      </button>

      <dialog
        id="mobile-toc"
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="mobile-toc-title"
        tabIndex={-1}
        onClose={() => {
          drag.reset();
          setSearchHeight(null);
          setOpen(false);
          triggerRef.current?.focus({ preventScroll: true });
        }}
      >
        <button
          type="button"
          className={styles.backdrop}
          aria-hidden="true"
          tabIndex={-1}
          onClick={closeSheet}
        />
        <div
          ref={sheetRef}
          className={styles.sheet}
          style={{
            transform: `translateY(${drag.dragOffset}px)`,
            // Keep the sheet at its pre-search size so results do not collapse it.
            minHeight:
              normalizedQuery && searchHeight ? `min(${searchHeight}px, 80dvh)` : undefined,
          }}
        >
          <div
            className={`${styles.dragArea}${drag.dragging ? ` ${styles.dragging}` : ""}`}
            onPointerDown={drag.onPointerDown}
            onPointerMove={drag.onPointerMove}
            onPointerUp={drag.onPointerUp}
            onPointerCancel={drag.onPointerCancel}
          >
            <div className={styles.handle} aria-hidden="true" />

            <div className={styles.header}>
              <h2 id="mobile-toc-title" className={styles.title}>
                On this page
              </h2>
              <button
                type="button"
                className={styles.close}
                onClick={closeSheet}
                aria-label="Close table of contents"
              >
                ×
              </button>
            </div>
          </div>

          <div className={styles.search}>
            <input
              type="search"
              className={styles.input}
              value={query}
              onChange={(event) => {
                const value = event.target.value;
                if (!query.trim() && value.trim()) {
                  // Capture the unfiltered height before the list re-renders.
                  const sheet = sheetRef.current;
                  setSearchHeight(sheet ? sheet.getBoundingClientRect().height : null);
                } else if (!value.trim()) {
                  setSearchHeight(null);
                }
                setQuery(value);
              }}
              placeholder="Jump to a section…"
              aria-label="Filter table of contents"
            />
          </div>

          <MobileTocList
            filtered={filtered}
            groups={groups}
            activeId={activeId}
            expanded={expanded}
            listRef={listRef}
            onSelect={selectFromLink}
            onToggle={toggleGroup}
          />

          <div className={styles.footer}>
            <button type="button" className={styles.backToTop} onClick={scrollToTop}>
              ↑ Back to top
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
