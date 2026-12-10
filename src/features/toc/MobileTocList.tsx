import type { TocItem } from "~/server/parser";
import type { TocGroup } from "./mobileTocGroups";
import styles from "./MobileToc.module.css";

interface MobileTocListProps {
  filtered: TocItem[] | null;
  groups: TocGroup[];
  activeId: string;
  expanded: Set<string>;
  listRef: React.RefObject<HTMLElement | null>;
  onSelect: (event: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
  onToggle: (id: string) => void;
}

export function MobileTocList({
  filtered,
  groups,
  activeId,
  expanded,
  listRef,
  onSelect,
  onToggle,
}: MobileTocListProps) {
  return (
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
              onClick={(event) => onSelect(event, item.id)}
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
            activeId === group.item.id || group.children.some((child) => child.id === activeId);

          return (
            <div key={group.item.id} className={styles.group}>
              <div className={styles.groupRow}>
                <a
                  href={`#${group.item.id}`}
                  data-heading-id={group.item.id}
                  className={`${styles.link} ${styles.groupLink}${groupActive ? ` ${styles.groupActive}` : ""}`}
                  aria-current={activeId === group.item.id ? "location" : undefined}
                  onClick={(event) => onSelect(event, group.item.id)}
                >
                  {group.item.text}
                </a>
                {hasChildren && (
                  <button
                    type="button"
                    className={styles.toggle}
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Hide" : "Show"} subsections for ${group.item.text}`}
                    onClick={() => onToggle(group.item.id)}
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
                      onClick={(event) => onSelect(event, child.id)}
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
  );
}
