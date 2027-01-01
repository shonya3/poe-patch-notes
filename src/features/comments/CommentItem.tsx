import { memo, useMemo } from "react";
import { timeAgo } from "~/server/parser";
import type { Poe2Comment } from "./parser";
import { commentsText, type CommentsLang } from "./labels";
import styles from "./CommentItem.module.css";

interface CommentItemProps {
  comment: Poe2Comment;
  lang: CommentsLang;
}

function CommentItemView({ comment, lang }: CommentItemProps) {
  const text = commentsText[lang];
  const html = useMemo(() => ({ __html: comment.html }), [comment.html]);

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
    <li className={styles.comment}>
      {comment.replies.length > 0 && <span className={styles.threadLine} aria-hidden="true" />}
      <div className={styles.meta}>
        {comment.authorAvatar && !comment.deleted && (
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
        )}
        {profileUrl ? (
          <a className={styles.author} href={profileUrl} target="_blank" rel="noopener noreferrer">
            {author}
          </a>
        ) : (
          <span className={styles.author}>{author}</span>
        )}
        {comment.authorStaff && !comment.deleted && (
          <span className={styles.staff}>{text.staff}</span>
        )}
        {time && (
          <time className={styles.time} dateTime={comment.createdAt}>
            {time}
          </time>
        )}
        {comment.votes !== 0 && (
          <span className={styles.votes} aria-label={text.votes(comment.votes)}>
            {comment.votes > 0 ? `▲ ${comment.votes}` : `▼ ${Math.abs(comment.votes)}`}
          </span>
        )}
      </div>

      {comment.deleted ? (
        <p className={styles.deleted}>{text.deletedComment}</p>
      ) : (
        comment.html && <div className={styles.body} dangerouslySetInnerHTML={html} />
      )}

      {comment.replies.length > 0 && (
        <ol className={styles.replies}>
          {comment.replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} lang={lang} />
          ))}
        </ol>
      )}
    </li>
  );
}

export const CommentItem = memo(CommentItemView);
