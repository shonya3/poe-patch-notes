import { useEffect, useMemo, useRef } from "react";
import type { TocItem } from "~/server/parser";
import { scrollToHeading } from "./useActiveHeading";
import { groupItems } from "./tocGroups";
import { useTocExpansion } from "./useTocExpansion";
import styles from "./DesktopToc.module.css";

/** Long tables of contents collapse subheadings into their parent section. */
const COLLAPSE_THRESHOLD = 30;

interface LinkMetrics {
  /** Offset from the top of the scroll container's content. */
  top: number;
  bottom: number;
}

interface TocMetrics {
  height: number;
  links: Map<string, LinkMetrics>;
}

export function DesktopToc({
  items,
  activeId,
  showComments = false,
}: {
  items: TocItem[];
  activeId: string;
  showComments?: boolean;
}) {
  const linksRef = useRef<HTMLElement>(null);
  const metricsRef = useRef<TocMetrics | null>(null);
  // Mirror `nav.scrollTop` so section changes never have to read layout.
  const navScrollRef = useRef(0);

  const collapsible = items.length > COLLAPSE_THRESHOLD;
  const groups = useMemo(
    () => (collapsible ? groupItems(items, { includeLevelOne: true }) : []),
    [collapsible, items],
  );
  const { expanded, expandGroup, toggleGroup } = useTocExpansion({
    groups,
    activeId,
    enabled: collapsible,
  });

  // Measure link offsets once and again only when the list itself resizes.
  // This keeps the active-item effect from forcing layout on the huge article.
  useEffect(() => {
    const nav = linksRef.current;
    if (!nav) return;

    let mounted = true;

    const measure = () => {
      if (!mounted) return;
      const navRect = nav.getBoundingClientRect();
      const scrollTop = nav.scrollTop;
      navScrollRef.current = scrollTop;
      const links = new Map<string, LinkMetrics>();

      for (const link of nav.querySelectorAll<HTMLElement>("a[data-toc-link]")) {
        const id = link.dataset.tocLink;
        if (!id) continue;
        const rect = link.getBoundingClientRect();
        links.set(id, {
          top: rect.top - navRect.top + scrollTop,
          bottom: rect.bottom - navRect.top + scrollTop,
        });
      }

      metricsRef.current = { height: nav.clientHeight, links };
    };

    measure();

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(nav);
    // Font loading can change line wrapping without resizing the nav box.
    document.fonts.ready.then(measure);

    return () => {
      mounted = false;
      resizeObserver.disconnect();
    };
  }, [expanded]);

  // Track manual scrolling of the list without reading it back later.
  useEffect(() => {
    const nav = linksRef.current;
    if (!nav) return;
    const onScroll = () => {
      navScrollRef.current = nav.scrollTop;
    };
    nav.addEventListener("scroll", onScroll, { passive: true });
    return () => nav.removeEventListener("scroll", onScroll);
  }, []);

  // Keep the highlighted section visible inside the scrollable list.
  useEffect(() => {
    const nav = linksRef.current;
    if (!nav) return;
    if (!activeId) {
      navScrollRef.current = 0;
      nav.scrollTop = 0;
      return;
    }

    // Wait for scrolling to settle: adjusting the list on every heading would
    // force a layout per section while still producing the same end state.
    const timer = window.setTimeout(() => {
      const metrics = metricsRef.current;
      if (!metrics) return;
      const { height, links } = metrics;
      const link = links.get(activeId);
      if (!link) return;

      const scrollTop = navScrollRef.current;
      if (link.top < scrollTop) {
        const next = Math.max(0, link.top - 8);
        navScrollRef.current = next;
        nav.scrollTop = next;
      } else if (link.bottom > scrollTop + height) {
        const next = link.bottom - height + 8;
        navScrollRef.current = next;
        nav.scrollTop = next;
      }
    }, 120);

    return () => window.clearTimeout(timer);
  }, [activeId]);

  const renderLink = (item: TocItem) => {
    const levelClass =
      item.level === 1 ? styles.tocH1 : item.level === 2 ? styles.tocH2 : styles.tocH3;
    const isActive = activeId === item.id;
    return (
      <a
        key={item.id}
        href={`#${item.id}`}
        data-toc-link={item.id}
        className={`${styles.tocLink} ${levelClass}${isActive ? ` ${styles.active}` : ""}`}
        aria-current={isActive ? "location" : undefined}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          scrollToHeading(item.id);
        }}
      >
        {item.text}
      </a>
    );
  };

  return (
    <aside className={styles.toc}>
      <div className={styles.tocInner}>
        <div className={styles.tocLabel}>On this page</div>
        <nav ref={linksRef} className={styles.tocLinks} aria-label="Sections">
          {collapsible
            ? groups.map((group) => {
                const hasChildren = group.children.length > 0;
                const isExpanded = expanded.has(group.item.id);
                const levelClass =
                  group.item.level === 1
                    ? styles.tocH1
                    : group.item.level === 2
                      ? styles.tocH2
                      : styles.tocH3;
                const isActive = activeId === group.item.id;

                return (
                  <div key={group.item.id} className={styles.group}>
                    <div className={styles.groupRow}>
                      <a
                        href={`#${group.item.id}`}
                        data-toc-link={group.item.id}
                        className={`${styles.tocLink} ${levelClass}${isActive ? ` ${styles.active}` : ""}`}
                        aria-current={isActive ? "location" : undefined}
                        onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                            return;
                          event.preventDefault();
                          if (hasChildren) expandGroup(group.item.id);
                          scrollToHeading(group.item.id);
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
                          onClick={() => toggleGroup(group.item.id)}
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

                    {hasChildren && isExpanded && group.children.map(renderLink)}
                  </div>
                );
              })
            : items.map(renderLink)}
        </nav>
        {showComments && (
          <a
            href="#comments"
            className={styles.commentsLink}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              scrollToHeading("comments");
            }}
          >
            Show Comments
          </a>
        )}
      </div>
    </aside>
  );
}
