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
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="M2 5h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="M5 2v6M2 5h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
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
              {comment.votes > 0 ? `▲ ${comment.votes}` : `▼ ${Math.abs(comment.votes)}`}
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
