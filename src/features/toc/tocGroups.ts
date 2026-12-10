import type { TocItem } from "~/server/parser";

export interface TocGroup {
  item: TocItem;
  children: TocItem[];
}

interface GroupItemsOptions {
  /**
   * Keep level-1 headings as standalone groups. The desktop TOC shows the
   * article title, while the mobile sheet starts at the first section.
   */
  includeLevelOne?: boolean;
}

export function groupItems(items: TocItem[], options: GroupItemsOptions = {}): TocGroup[] {
  const { includeLevelOne = false } = options;
  const groups: TocGroup[] = [];
  let current: TocGroup | null = null;

  for (const item of items) {
    if (item.level <= 1) {
      if (includeLevelOne) {
        groups.push({ item, children: [] });
        current = null;
      }
      continue;
    }

    if (item.level <= 2 || !current) {
      current = { item, children: [] };
      groups.push(current);
    } else {
      current.children.push(item);
    }
  }

  return groups;
}
