import { memo, useCallback, useMemo, useState } from "react";
import { timeAgo } from "~/server/parser";
import type { Poe2Comment } from "./parser";
import { commentsText, type CommentsLang } from "./labels";
import styles from "./CommentItem.module.css";

interface CommentItemProps {
  comment: Poe2Comment;
  lang: CommentsLang;
  onCollapseParent?: () => void;
  isLastReply?: boolean;
}

function MinusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 1a9 9 0 100 18 9 9 0 000-18Zm0 16.2a7.2 7.2 0 117.2-7.2 7.208 7.208 0 01-7.2 7.2ZM6 9.1h8v1.8H6Z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 1a9 9 0 100 18 9 9 0 000-18Zm0 16.2a7.2 7.2 0 117.2-7.2 7.208 7.208 0 01-7.2 7.2Zm.9-8.1H14v1.8h-3.1V14H9.1v-3.1H6V9.1h3.1V6h1.8v3.1Z" />
    </svg>
  );
}

function VoteArrow({ down = false }: { down?: boolean }) {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true">
      <path
        d={down ? "M4 6.5 1 1.5h6Z" : "M4 1.5 7 6.5H1Z"}
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CommentItemView({
  comment,
  lang,
  onCollapseParent,
  isLastReply = false,
}: CommentItemProps) {
  const text = commentsText[lang];
  const html = useMemo(() => ({ __html: comment.html }), [comment.html]);
  const [collapsed, setCollapsed] = useState(false);
  const collapse = useCallback(() => setCollapsed(true), []);
  const hasReplies = comment.replies.length > 0;
  const repliesId = `comment-replies-${comment.id}`;

  const rawAuthor = comment.author.trim();
  // remove discrimanator part of nickname (#1234)
  const displayAuthor = rawAuthor.replace(/#\d+$/, "").trim();
  const author =
    comment.deleted && (!rawAuthor || /^deleted user$/i.test(rawAuthor))
      ? text.deletedAuthor
      : displayAuthor || rawAuthor || text.deletedAuthor;
  const profileUrl =
    !comment.deleted && rawAuthor
      ? `https://www.pathofexile.com/account/view-profile/${encodeURIComponent(rawAuthor)}`
      : null;
  const time = comment.createdAt ? timeAgo(comment.createdAt) : "";

  return (
    <li className={collapsed ? `${styles.comment} ${styles.collapsed}` : styles.comment}>
      {onCollapseParent && (
        <span
          className={
            isLastReply
              ? `${styles.parentLineSegment} ${styles.parentLineSegmentLast}`
              : styles.parentLineSegment
          }
          onClick={onCollapseParent}
          aria-hidden="true"
        />
      )}
      <div className={styles.content}>
        {hasReplies && !collapsed && (
          <button
            type="button"
            className={styles.threadLine}
            onClick={collapse}
            aria-expanded={true}
            aria-controls={repliesId}
            aria-label={text.collapseReplies}
          />
        )}
        <div className={styles.meta}>
          {hasReplies && collapsed ? (
            <button
              type="button"
              className={styles.expandButton}
              onClick={() => setCollapsed(false)}
              aria-expanded={false}
              aria-label={text.expandReplies}
            >
              <PlusIcon />
            </button>
          ) : (
            comment.authorAvatar &&
            !comment.deleted && (
              <img
                className={styles.avatar}
                src={comment.authorAvatar}
                alt=""
                width={24}
                height={24}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
              />
            )
          )}
          {profileUrl ? (
            <a
              className={styles.author}
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {author}
            </a>
          ) : (
            <span className={styles.author}>{author}</span>
          )}
          {!collapsed && comment.authorStaff && !comment.deleted && (
            <span className={styles.staff}>{text.staff}</span>
          )}
          {time && (
            <time className={styles.time} dateTime={comment.createdAt}>
              {time}
            </time>
          )}
          {!collapsed && comment.votes !== 0 && (
            <span className={styles.votes} aria-label={text.votes(comment.votes)}>
              <VoteArrow down={comment.votes < 0} />
              {Math.abs(comment.votes)}
            </span>
          )}
        </div>

        {!collapsed &&
          (comment.deleted ? (
            <p className={styles.deleted}>{text.deletedComment}</p>
          ) : (
            comment.html && <div className={styles.body} dangerouslySetInnerHTML={html} />
          ))}
      </div>

      {hasReplies && (
        <div className={styles.repliesWrap} hidden={collapsed}>
          <span className={styles.collapseTip} aria-hidden="true">
            <MinusIcon />
          </span>
          <ol id={repliesId} className={styles.replies}>
            {comment.replies.map((reply, index) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                lang={lang}
                onCollapseParent={collapse}
                isLastReply={index === comment.replies.length - 1}
              />
            ))}
          </ol>
        </div>
      )}
    </li>
  );
}

export const CommentItem = memo(CommentItemView);
