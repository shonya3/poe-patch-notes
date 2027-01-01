import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { fallback, object, picklist } from "valibot";
import { getThreadCommentsFn, getThreadContentFn } from "~/server/functions";
import { CommentsSection } from "~/features/comments/CommentsSection";
import { Toc } from "~/features/toc/Toc";
import { PATCH_NOTES_0_5_THREAD_IDS } from "~/consts";
import threadProseCss from "./thread-prose.css?url";

const ThreadSearchSchema = object({ lang: fallback(picklist(["en", "ru"]), "en") });

export const Route = createFileRoute("/thread/$threadId")({
  validateSearch: ThreadSearchSchema,
  loaderDeps: ({ search: { lang } }) => ({ lang }),
  loader: async ({ params, deps }) => {
    const commentsPromise = params.threadId.startsWith("poe2-")
      ? getThreadCommentsFn({ data: { threadId: params.threadId, offset: 0 } }).catch((error) => {
          console.error(`[comments] initial load failed for ${params.threadId}`, error);
          return null;
        })
      : null;

    return {
      ...(await getThreadContentFn({ data: { threadId: params.threadId, lang: deps.lang } })),
      lang: deps.lang,
      commentsPromise,
    };
  },
  component: ThreadPage,
  head: ({ params, loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Thread"} — PoE Patch Notes` },
      ...((PATCH_NOTES_0_5_THREAD_IDS as readonly string[]).includes(params.threadId)
        ? [{ property: "og:image", content: "/img/RotAInfographic.webp" }]
        : []),
    ],
    links: [{ rel: "stylesheet", href: threadProseCss }],
  }),
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  const { content, toc, forumUrl, subforumId, subforumName, lang, commentsPromise } =
    Route.useLoaderData();

  const contentHtml = useMemo(() => ({ __html: content }), [content]);

  return (
    <div className="container thread-layout">
      <div className="thread-content">
        {subforumId && subforumName && (
          <Link
            to="/forum/$forumId"
            params={{ forumId: subforumId }}
            search={{ page: 1, lang }}
            className="forum-breadcrumb"
          >
            ← {subforumName}
          </Link>
        )}
        <a href={forumUrl} className="forum-link" target="_blank">
          {lang === "ru" ? "Посмотреть на форуме →" : "View on forum →"}
        </a>
        <div dangerouslySetInnerHTML={contentHtml} />
        {commentsPromise && (
          <CommentsSection threadId={threadId} lang={lang} commentsPromise={commentsPromise} />
        )}
      </div>
      {toc.length > 0 && <Toc items={toc} showComments={commentsPromise !== null} />}
    </div>
  );
}
