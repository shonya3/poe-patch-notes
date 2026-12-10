import { useCallback, useEffect, useRef, useState } from "react";
import type { TocGroup } from "./tocGroups";

interface UseTocExpansionOptions {
  groups: TocGroup[];
  activeId: string;
  /** Disable while the TOC is not visible (or not collapsible). */
  enabled?: boolean;
}

/**
 * Keeps the group containing the active heading expanded while collapsing
 * groups that were opened automatically. Groups the user opens manually are
 * tracked separately and stay open until they close them.
 */
export function useTocExpansion({
  groups,
  activeId,
  enabled = true,
}: UseTocExpansionOptions) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  // Groups opened by the watcher (as opposed to the user) so they can be
  // closed again once the active section moves elsewhere.
  const autoExpandedRef = useRef<Set<string>>(new Set());
  // Groups the user expanded explicitly; these are never auto-collapsed.
  const manualExpandedRef = useRef<Set<string>>(new Set());

  const expandGroup = useCallback((id: string) => {
    setExpanded((previous) => {
      if (previous.has(id)) return previous;
      const next = new Set(previous);
      next.add(id);
      return next;
    });
  }, []);

  const collapseAutoGroups = useCallback(() => {
    const previousAuto = autoExpandedRef.current;
    if (!previousAuto.size) return;
    autoExpandedRef.current = new Set();
    setExpanded((previous) => {
      const next = new Set(previous);
      let changed = false;
      for (const id of previousAuto) {
        if (next.delete(id)) changed = true;
      }
      return changed ? next : previous;
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const group = activeId
      ? groups.find(
          (candidate) =>
            candidate.item.id === activeId ||
            candidate.children.some((child) => child.id === activeId),
        )
      : undefined;
    const previousAuto = autoExpandedRef.current;

    if (!group || !group.children.length) {
      collapseAutoGroups();
      return;
    }

    const groupId = group.item.id;
    const isManual = manualExpandedRef.current.has(groupId);
    autoExpandedRef.current = isManual ? new Set() : new Set([groupId]);

    setExpanded((previous) => {
      const next = new Set(previous);
      let changed = false;
      for (const id of previousAuto) {
        if (id !== groupId && !manualExpandedRef.current.has(id) && next.delete(id)) {
          changed = true;
        }
      }
      if (!isManual && !next.has(groupId)) {
        next.add(groupId);
        changed = true;
      }
      return changed ? next : previous;
    });
  }, [activeId, enabled, groups, collapseAutoGroups]);

  const toggleGroup = useCallback(
    (id: string) => {
      autoExpandedRef.current.delete(id);
      if (expanded.has(id)) manualExpandedRef.current.delete(id);
      else manualExpandedRef.current.add(id);

      setExpanded((previous) => {
        const next = new Set(previous);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [expanded],
  );

  return { expanded, expandGroup, toggleGroup };
}
