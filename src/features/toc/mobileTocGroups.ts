import type { TocItem } from "~/server/parser";

export interface TocGroup {
  item: TocItem;
  children: TocItem[];
}

export function groupItems(items: TocItem[]): TocGroup[] {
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
