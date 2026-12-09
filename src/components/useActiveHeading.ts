import { useEffect, useState } from "react";
import type { TocItem } from "~/server/parser";

const ACTIVE_OFFSET = 80;

interface HeadingOffset {
  id: string;
  /** Distance from the top of the document, in pixels. */
  top: number;
}

/**
 * Tracks which heading is currently at the top of the viewport.
 *
 * Heading positions are measured once and re-measured only when the document
 * changes size (resize, image/font loading). Scrolling then binary-searches
 * cached offsets, so it never forces a layout read.
 */
export function useActiveHeading(items: TocItem[]): string {
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    let frame = 0;
    let headings: HeadingOffset[] = [];
    let pageHeight = 0;
    let lastId: string | null = null;

    const measure = () => {
      const scrollY = window.scrollY;
      headings = [];

      for (const item of items) {
        const element = document.getElementById(item.id);
        if (!element) continue;
        headings.push({ id: item.id, top: element.getBoundingClientRect().top + scrollY });
      }

      // Some mobile browsers briefly report a collapsed scroll height while
      // the page is scroll-locked; take the largest value available.
      pageHeight = Math.max(
        document.body.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.clientHeight,
        document.documentElement.scrollHeight,
        document.documentElement.offsetHeight,
      );
    };

    const update = () => {
      frame = 0;
      let current = "";
      const scrollY = window.scrollY;

      if (scrollY > 1 && headings.length) {
        const last = headings[headings.length - 1];
        const atBottom = scrollY + window.innerHeight >= pageHeight - 1;

        // Only fall back to the last section when it is actually in view.
        if (atBottom && last.top - scrollY <= window.innerHeight) {
          current = last.id;
        } else {
          // Headings are in document order, so find the last one above the
          // offset instead of touching every element.
          let low = 0;
          let high = headings.length - 1;
          while (low <= high) {
            const middle = (low + high) >> 1;
            if (headings[middle].top - scrollY <= ACTIVE_OFFSET) {
              current = headings[middle].id;
              low = middle + 1;
            } else {
              high = middle - 1;
            }
          }
        }
      }

      if (current !== lastId) {
        lastId = current;
        setActiveId(current);
      }
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const remeasure = () => {
      measure();
      onScroll();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", remeasure);

    // Re-measure when images, fonts, or the viewport change the layout.
    const resizeObserver = new ResizeObserver(remeasure);
    resizeObserver.observe(document.body);

    measure();
    update();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", remeasure);
      resizeObserver.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [items]);

  return activeId;
}

/** Scrolls to a heading and keeps the URL hash in sync. */
export function scrollToHeading(id: string) {
  const element = document.getElementById(id);
  if (!element) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({
    behavior: reduceMotion ? "auto" : "smooth",
    block: "start",
  });
  window.history.pushState(null, "", `#${id}`);
}
