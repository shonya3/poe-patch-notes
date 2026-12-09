import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TocItem } from "~/server/parser";
import { scrollToHeading } from "./useActiveHeading";
import styles from "./MobileToc.module.css";

interface TocGroup {
  item: TocItem;
  children: TocItem[];
}

function groupItems(items: TocItem[]): TocGroup[] {
  const groups: TocGroup[] = [];
  let current: TocGroup | null = null;

  for (const item of items) {
    if (item.level === 1) continue;
    if (item.level <= 2 || !current) {
      current = { item, children: [] };
      groups.push(current);
    } else {
      current.children.push(item);
    }
  }

  return groups;
}

const isModifiedClick = (event: React.MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

interface DragState {
  pointerId: number;
  startY: number;
  lastY: number;
  lastTime: number;
  offset: number;
  velocity: number;
  active: boolean;
}

const idleDrag = (): DragState => ({
  pointerId: -1,
  startY: 0,
  lastY: 0,
  lastTime: 0,
  offset: 0,
  velocity: 0,
  active: false,
});

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function MobileToc({ items, activeId }: { items: TocItem[]; activeId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const pendingSelectRef = useRef<string | null>(null);
  const dragRef = useRef<DragState>(idleDrag());
  const sheetAnimationRef = useRef<Animation | null>(null);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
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
    sheetAnimationRef.current?.cancel();
    setDragOffset(0);
    // Make the dialog itself the initial focus target so the browser does not
    // scroll a control into view when the sheet opens.
    dialog.setAttribute("autofocus", "");
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    setQuery("");
    setSearchHeight(null);
    setOpen(true);

    const sheet = sheetRef.current;
    if (sheet && !prefersReducedMotion()) {
      sheetAnimationRef.current = sheet.animate(
        [{ transform: "translateY(100%)" }, { transform: "translateY(0px)" }],
        { duration: 220, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
      );
      sheetAnimationRef.current.onfinish = () => {
        sheetAnimationRef.current = null;
      };
    }
  };

  const closeSheet = () => {
    sheetAnimationRef.current?.cancel();
    sheetAnimationRef.current = null;
    dragRef.current = idleDrag();
    setDragging(false);
    setDragOffset(0);
    setSearchHeight(null);
    dialogRef.current?.close();
    setOpen(false);
  };

  const onDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;

    sheetAnimationRef.current?.cancel();
    sheetAnimationRef.current = null;

    const now = performance.now();
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: now,
      offset: 0,
      velocity: 0,
      active: true,
    };
    setDragging(true);
    setDragOffset(0);

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events cannot capture a pointer; the gesture still works.
    }
  };

  const onDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || event.pointerId !== drag.pointerId) return;

    const now = performance.now();
    const elapsed = now - drag.lastTime;
    if (elapsed > 0) {
      const instantVelocity = (event.clientY - drag.lastY) / elapsed;
      drag.velocity = drag.velocity * 0.7 + instantVelocity * 0.3;
    }
    drag.lastY = event.clientY;
    drag.lastTime = now;

    const offset = Math.max(0, event.clientY - drag.startY);
    drag.offset = offset;
    setDragOffset(offset);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>, canceled = false) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    drag.active = false;

    try {
      if (event.currentTarget.hasPointerCapture(drag.pointerId)) {
        event.currentTarget.releasePointerCapture(drag.pointerId);
      }
    } catch {
      // Ignore capture failures.
    }

    setDragging(false);

    const sheet = sheetRef.current;
    if (!sheet || canceled) {
      setDragOffset(0);
      return;
    }

    const height = sheet.getBoundingClientRect().height;
    const shouldDismiss =
      drag.offset > Math.min(height * 0.3, 160) || (drag.offset > 24 && drag.velocity > 0.55);

    sheetAnimationRef.current?.cancel();
    sheetAnimationRef.current = sheet.animate(
      shouldDismiss
        ? [{ transform: `translateY(${drag.offset}px)` }, { transform: "translateY(100%)" }]
        : [{ transform: `translateY(${drag.offset}px)` }, { transform: "translateY(0px)" }],
      {
        duration: prefersReducedMotion() ? 0 : shouldDismiss ? 180 : 200,
        easing: shouldDismiss ? "ease-in" : "ease-out",
      },
    );
    sheetAnimationRef.current.onfinish = () => {
      sheetAnimationRef.current = null;
      if (shouldDismiss) closeSheet();
      else setDragOffset(0);
    };
  };

  const selectHeading = (id: string) => {
    pendingSelectRef.current = id;
    closeSheet();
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
    return () => {
      sheetAnimationRef.current?.cancel();
      sheetAnimationRef.current = null;
    };
  }, []);

  // Close the sheet if the viewport grows into the desktop layout.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 769px)");
    const onChange = () => {
      if (media.matches) closeSheet();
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
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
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
          sheetAnimationRef.current?.cancel();
          sheetAnimationRef.current = null;
          dragRef.current = idleDrag();
          setDragging(false);
          setDragOffset(0);
          setSearchHeight(null);
          setOpen(false);
          triggerRef.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeSheet();
        }}
      >
        <div
          ref={sheetRef}
          className={styles.sheet}
          style={{
            transform: `translateY(${dragOffset}px)`,
            // Keep the sheet at its pre-search size so results do not collapse it.
            minHeight:
              normalizedQuery && searchHeight ? `min(${searchHeight}px, 80dvh)` : undefined,
          }}
        >
          <div
            className={`${styles.dragArea}${dragging ? ` ${styles.dragging}` : ""}`}
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={finishDrag}
            onPointerCancel={(event) => finishDrag(event, true)}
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

          <nav ref={listRef} className={styles.list} aria-label="Sections">
            {filtered ? (
              filtered.length ? (
                filtered.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    data-heading-id={item.id}
                    className={`${styles.link} ${item.level >= 3 ? styles.subLink : ""}${activeId === item.id ? ` ${styles.active}` : ""}`}
                    aria-current={activeId === item.id ? "location" : undefined}
                    onClick={(event) => {
                      if (isModifiedClick(event)) return;
                      event.preventDefault();
                      selectHeading(item.id);
                    }}
                  >
                    {item.text}
                  </a>
                ))
              ) : (
                <p className={styles.empty}>No matching sections.</p>
              )
            ) : (
              groups.map((group) => {
                const hasChildren = group.children.length > 0;
                const isExpanded = expanded.has(group.item.id);
                const groupActive =
                  activeId === group.item.id ||
                  group.children.some((child) => child.id === activeId);

                return (
                  <div key={group.item.id} className={styles.group}>
                    <div className={styles.groupRow}>
                      <a
                        href={`#${group.item.id}`}
                        data-heading-id={group.item.id}
                        className={`${styles.link} ${styles.groupLink}${groupActive ? ` ${styles.groupActive}` : ""}`}
                        aria-current={activeId === group.item.id ? "location" : undefined}
                        onClick={(event) => {
                          if (isModifiedClick(event)) return;
                          event.preventDefault();
                          selectHeading(group.item.id);
                        }}
                      >
                        {group.item.text}
                      </a>
                      {hasChildren && (
                        <button
                          type="button"
                          className={styles.toggle}
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? "Hide" : "Show"} subsections for ${group.item.text}`}
                          onClick={() =>
                            setExpanded((previous) => {
                              const next = new Set(previous);
                              if (next.has(group.item.id)) next.delete(group.item.id);
                              else next.add(group.item.id);
                              return next;
                            })
                          }
                        >
                          <span
                            className={`${styles.chevron}${isExpanded ? ` ${styles.chevronOpen}` : ""}`}
                            aria-hidden="true"
                          >
                            ›
                          </span>
                        </button>
                      )}
                    </div>

                    {hasChildren && isExpanded && (
                      <div className={styles.children}>
                        {group.children.map((child) => (
                          <a
                            key={child.id}
                            href={`#${child.id}`}
                            data-heading-id={child.id}
                            className={`${styles.link} ${styles.subLink}${activeId === child.id ? ` ${styles.active}` : ""}`}
                            aria-current={activeId === child.id ? "location" : undefined}
                            onClick={(event) => {
                              if (isModifiedClick(event)) return;
                              event.preventDefault();
                              selectHeading(child.id);
                            }}
                          >
                            {child.text}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </nav>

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
