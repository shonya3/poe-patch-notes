import { useState } from "react";
import { Await, Link } from "@tanstack/react-router";
import type { FeedThread } from "~/server/functions";
import { FeedSkeleton } from "./FeedSkeleton";
import { GroupFilter } from "./GroupFilter";
import { LatestFeedItem } from "./LatestFeedItem";
import styles from "./LatestSection.module.css";

const FEED_GROUPS = ["PoE1", "PoE2"] as const;
const DEFAULT_LIMIT = 5;

interface LatestSectionProps {
  feedPromise: Promise<FeedThread[]>;
  limit?: number;
}

export function LatestSection({ feedPromise, limit = DEFAULT_LIMIT }: LatestSectionProps) {
  const [active, setActive] = useState<Set<string>>(() => new Set(FEED_GROUPS));

  const toggle = (group: string) => {
    setActive((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  return (
    <section>
      <h2 className="section-heading">Latest</h2>
      <GroupFilter groups={FEED_GROUPS} active={active} onToggle={toggle} />
      <Await promise={feedPromise} fallback={<FeedSkeleton items={limit} />}>
        {(feed) => {
          const filtered = feed.filter((thread) => active.has(thread.groupLabel));
          const preview = filtered.slice(0, limit);

          if (filtered.length === 0) {
            return <p className={styles.empty}>No threads found in the last 30 days.</p>;
          }

          return (
            <>
              <ul className={styles.feed}>
                {preview.map((thread) => (
                  <LatestFeedItem key={`${thread.lang}-${thread.id}`} t={thread} />
                ))}
              </ul>
              <Link to="/latest" className={styles.viewAll}>
                View all →
              </Link>
            </>
          );
        }}
      </Await>
    </section>
  );
}
