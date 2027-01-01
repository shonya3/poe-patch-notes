import { useState } from "react";
import { Await } from "@tanstack/react-router";
import { getThreadCommentsFn, type ThreadCommentsPage } from "~/server/functions";
import { CommentItem } from "./CommentItem";
import { commentsText, type CommentsLang } from "./labels";
import type { Poe2Comment } from "./parser";
import styles from "./CommentsSection.module.css";

interface CommentsSectionProps {
  threadId: string;
  lang: CommentsLang;
  commentsPromise: Promise<ThreadCommentsPage | null>;
}

export function CommentsSection({ threadId, lang, commentsPromise }: CommentsSectionProps) {
  return (
    <section id="comments" className={styles.comments} aria-label={commentsText[lang].heading}>
      <Await promise={commentsPromise} fallback={<CommentsFallback lang={lang} />}>
        {(initialPage) => (
          <Comments key={threadId} threadId={threadId} lang={lang} initialPage={initialPage} />
        )}
      </Await>
    </section>
  );
}

function CommentsHeading({ lang, total }: { lang: CommentsLang; total?: number }) {
  return (
    <h2 className={styles.heading}>
      {commentsText[lang].heading}
      {total !== undefined && total > 0 && <span className={styles.count}>{total}</span>}
    </h2>
  );
}

function CommentsFallback({ lang }: { lang: CommentsLang }) {
  return (
    <>
      <CommentsHeading lang={lang} />
      <div className={styles.skeleton} aria-hidden="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className={styles.skeletonItem}>
            <div className={styles.skeletonMeta} />
            <div className={styles.skeletonLine} />
            <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
          </div>
        ))}
      </div>
    </>
  );
}

function Comments({
  threadId,
  lang,
  initialPage,
}: {
  threadId: string;
  lang: CommentsLang;
  initialPage: ThreadCommentsPage | null;
}) {
  const text = commentsText[lang];
  const [comments, setComments] = useState<Poe2Comment[]>(() => initialPage?.comments ?? []);
  const [total, setTotal] = useState(initialPage?.total ?? 0);
  const [hasMore, setHasMore] = useState(initialPage?.hasMore ?? false);
  const [nextOffset, setNextOffset] = useState(initialPage?.nextOffset ?? 0);
  const [loadedOnce, setLoadedOnce] = useState(initialPage !== null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(initialPage === null);

  const loadNext = async () => {
    if (loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const page = await getThreadCommentsFn({ data: { threadId, offset: nextOffset } });
      setComments((current) => [...current, ...page.comments]);
      setTotal(page.total);
      setHasMore(page.hasMore);
      setNextOffset(page.nextOffset);
      setLoadedOnce(true);
    } catch (error) {
      console.error("[comments] load failed", error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  if (!loadedOnce && failed) {
    return (
      <>
        <CommentsHeading lang={lang} />
        <div className={styles.status}>
          <p>{text.loadFailed}</p>
          <button type="button" className={styles.retry} onClick={loadNext} disabled={loading}>
            {loading ? text.loading : text.retry}
          </button>
        </div>
      </>
    );
  }

  if (loadedOnce && comments.length === 0) {
    return (
      <>
        <CommentsHeading lang={lang} total={total} />
        <p className={styles.status}>{text.empty}</p>
      </>
    );
  }

  return (
    <>
      <CommentsHeading lang={lang} total={total} />
      <ol className={styles.list}>
        {comments.map((comment) => (
          <CommentItem key={comment.id} comment={comment} lang={lang} />
        ))}
      </ol>
      {failed && (
        <p className={styles.error} role="alert">
          {text.loadFailed}
        </p>
      )}
      {hasMore && (
        <button type="button" className={styles.loadMore} onClick={loadNext} disabled={loading}>
          {loading ? text.loading : text.loadMore}
        </button>
      )}
    </>
  );
}
