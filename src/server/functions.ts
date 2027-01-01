import { createServerFn } from "@tanstack/react-start";
import { CACHE_NAMES, CACHE_TTL, cacheControl } from "../consts";
import {
  cleanThreadHtml,
  parseForumListing,
  parsePoe2PageTotal,
  parsePoe2Post,
  parsePoe2ThreadList,
  type TocItem,
  type ThreadLink,
} from "./parser";
import { parsePoe2Comments, type Poe2Comment } from "../features/comments/parser";
import {
  fallback,
  integer,
  object,
  pipe,
  string,
  minLength,
  number,
  minValue,
  picklist,
} from "valibot";

const FORUM_BASES = {
  en: "https://www.pathofexile.com/forum",
  ru: "https://ru.pathofexile.com/forum",
} as const;
const POE2_API_BASE = "https://pathofexile2.com/internal-api/community";
const POE2_WEB_BASE = "https://pathofexile2.com";
const POE2_TAG_NAMES: Record<"en" | "ru", Record<string, string>> = {
  en: { announcement: "News", "patch-notes": "Patch Notes" },
  ru: { announcement: "Новости", "patch-notes": "Списки изменений" },
};
/** The community API defaults to en_US; other locales must be requested explicitly. */
const poe2Locale = (lang: "en" | "ru"): string | null => (lang === "ru" ? "ru_RU" : null);
/** Page size used by the pathofexile2.com community API. */
const POE2_POSTS_PER_PAGE = 40;
/** `offset` is a top-level comment offset; the API decides how many fit per response. */
const POE2_COMMENTS_LIMIT = 30;
const stripHost = (u: string) => new URL(u).pathname;

async function fetchForumHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "PatchNotes/1.0" } });
  if (!res.ok) throw new Error(`PoE forum ${res.status} ${stripHost(url)}`);
  return res.text();
}

async function fetchPoe2Json(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": "PatchNotes/1.0", Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`PoE2 API ${res.status} ${stripHost(url)}`);
  return res.json();
}

const isPoe2ForumId = (forumId: string) => forumId.startsWith("poe2-");

interface ForumPage {
  threads: ThreadLink[];
  forumName: string | null;
  hasNextPage: boolean;
}

async function fetchPoe2ForumThreads(
  tagId: string,
  page: number,
  lang: "en" | "ru",
): Promise<ForumPage> {
  const offset = (page - 1) * POE2_POSTS_PER_PAGE;
  const locale = poe2Locale(lang);
  const localeQuery = locale ? `&locale=${locale}` : "";
  const url = `${POE2_API_BASE}/posts?limit=${POE2_POSTS_PER_PAGE}&offset=${offset}&sort=new&tags%5B%5D=${encodeURIComponent(tagId)}${localeQuery}`;
  const cache = await caches.open(CACHE_NAMES.forum);

  const cached = await cache.match(url);
  if (cached) {
    const json: Record<string, unknown> = await cached.json();
    console.log(`[forum-cache] HIT ${stripHost(url)}`);
    return {
      threads: json.threads as ThreadLink[],
      forumName: (json.forumName as string) ?? POE2_TAG_NAMES[lang][tagId] ?? tagId,
      hasNextPage: json.hasNextPage === true,
    };
  }

  console.log(`[forum-cache] MISS ${stripHost(url)}`);
  const json = await fetchPoe2Json(url);
  const threads = parsePoe2ThreadList(json);
  const total = parsePoe2PageTotal(json);
  const hasNextPage =
    total === null ? threads.length === POE2_POSTS_PER_PAGE : offset + threads.length < total;
  const forumName = POE2_TAG_NAMES[lang][tagId] ?? tagId;
  const cachedRes = new Response(JSON.stringify({ threads, forumName, hasNextPage }), {
    headers: { "Cache-Control": cacheControl(CACHE_TTL.forumListing) },
  });
  await cache.put(url, cachedRes);
  console.log(`[forum-cache] STORE ${stripHost(url)}`);
  return { threads, forumName, hasNextPage };
}

async function fetchPoe2ThreadContent(threadId: string, lang: "en" | "ru") {
  const postId = threadId.match(/^poe2-(\d+)$/)?.[1];
  if (!postId) throw new Error(`Invalid PoE2 post id: ${threadId}`);

  const locale = poe2Locale(lang);
  const localeQuery = locale ? `?locale=${locale}` : "";
  const apiUrl = `${POE2_API_BASE}/posts/${postId}${localeQuery}`;
  const forumUrl = `${POE2_WEB_BASE}${lang === "ru" ? "/ru" : ""}/community/post/${postId}`;
  const cache = await caches.open(CACHE_NAMES.thread);

  const cached = await cache.match(apiUrl);
  if (cached) {
    const json: Record<string, unknown> = await cached.json();
    console.log(`[thread-cache] HIT ${stripHost(apiUrl)} (${String(json.content).length} B)`);
    return {
      content: json.content as string,
      toc: json.toc as TocItem[],
      forumUrl,
      subforumId: (json.subforumId as string) ?? null,
      subforumName: (json.subforumName as string) ?? null,
      title: (json.title as string) ?? null,
    };
  }

  console.log(`[thread-cache] MISS ${stripHost(apiUrl)}`);
  const raw = await fetchPoe2Json(apiUrl);
  const parsed = parsePoe2Post(raw);
  const payload = {
    content: parsed.html,
    toc: parsed.toc,
    subforumId: parsed.subforumId,
    subforumName: parsed.subforumName,
    title: parsed.title,
  };
  const cachedRes = new Response(JSON.stringify(payload), {
    headers: { "Cache-Control": cacheControl(CACHE_TTL.threadContent) },
  });
  await cache.put(apiUrl, cachedRes);
  console.log(`[thread-cache] STORE ${stripHost(apiUrl)} (${parsed.html.length} B)`);
  return { ...payload, forumUrl };
}

async function fetchForumThreads(
  forumId: string,
  lang: "en" | "ru",
  page: number,
): Promise<ForumPage> {
  if (isPoe2ForumId(forumId)) {
    return fetchPoe2ForumThreads(forumId.slice("poe2-".length), page, lang);
  }

  const base = FORUM_BASES[lang];
  const url = `${base}/view-forum/${forumId}?page=${page}`;
  const cache = await caches.open(CACHE_NAMES.forum);

  const cached = await cache.match(url);
  if (cached) {
    const json: Record<string, unknown> = await cached.json();
    console.log(`[forum-cache] HIT ${stripHost(url)}`);
    return {
      threads: json.threads as ThreadLink[],
      forumName: (json.forumName as string) ?? null,
      hasNextPage: json.hasNextPage === true,
    };
  }

  console.log(`[forum-cache] MISS ${stripHost(url)}`);
  const raw = await fetchForumHtml(url);
  const { threads, forumName, hasNextPage } = parseForumListing(raw, lang, page);
  const cachedRes = new Response(JSON.stringify({ threads, forumName, hasNextPage }), {
    headers: { "Cache-Control": cacheControl(CACHE_TTL.forumListing) },
  });
  await cache.put(url, cachedRes);
  console.log(`[forum-cache] STORE ${stripHost(url)}`);
  return { threads, forumName, hasNextPage };
}

const ForumThreadsSchema = object({
  forumId: pipe(string(), minLength(1)),
  page: pipe(number(), minValue(1)),
  lang: fallback(picklist(["en", "ru"]), "en"),
});

export const getForumThreadsFn = createServerFn({ method: "GET" })
  .validator(ForumThreadsSchema)
  .handler(async ({ data }) => {
    const { threads, forumName, hasNextPage } = await fetchForumThreads(
      data.forumId,
      data.lang,
      data.page,
    );
    return {
      threads,
      forumName,
      hasNextPage,
      forumId: data.forumId,
      page: data.page,
      lang: data.lang,
    };
  });

export type FeedThread = {
  id: string;
  title: string;
  createdAt: string;
  forumLabel: string;
  groupLabel: string;
  lang: "en" | "ru";
  forumId: string;
};

const LATEST_SOURCES = [
  { forumId: "poe2-patch-notes", lang: "en", groupLabel: "PoE2", forumLabel: "Patch Notes" },
  { forumId: "poe2-patch-notes", lang: "ru", groupLabel: "PoE2", forumLabel: "Списки изменений" },
  { forumId: "poe2-announcement", lang: "en", groupLabel: "PoE2", forumLabel: "News" },
  { forumId: "poe2-announcement", lang: "ru", groupLabel: "PoE2", forumLabel: "Новости" },
  { forumId: "2212", lang: "en", groupLabel: "PoE2", forumLabel: "Patch Notes" },
  { forumId: "2272", lang: "ru", groupLabel: "PoE2", forumLabel: "Списки изменений" },
  { forumId: "2211", lang: "en", groupLabel: "PoE2", forumLabel: "News" },
  { forumId: "2271", lang: "ru", groupLabel: "PoE2", forumLabel: "Новости" },
  { forumId: "patch-notes", lang: "en", groupLabel: "PoE1", forumLabel: "Patch Notes" },
  { forumId: "patch-notes", lang: "ru", groupLabel: "PoE1", forumLabel: "Списки изменений" },
  { forumId: "news", lang: "en", groupLabel: "PoE1", forumLabel: "News" },
  { forumId: "news", lang: "ru", groupLabel: "PoE1", forumLabel: "Новости" },
] as const;

export const getLatestThreads = createServerFn({ method: "GET" }).handler(async () => {
  const results = await Promise.allSettled(
    LATEST_SOURCES.map((s) => fetchForumThreads(s.forumId, s.lang, 1)),
  );

  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const feed: FeedThread[] = [];

  for (let i = 0; i < LATEST_SOURCES.length; i++) {
    const res = results[i];
    if (res.status === "rejected") {
      console.error(
        `[latest-feed] FAIL ${LATEST_SOURCES[i].groupLabel} ${LATEST_SOURCES[i].forumId} ${LATEST_SOURCES[i].lang}`,
        res.reason,
      );
      continue;
    }
    for (const t of res.value.threads) {
      const ms = new Date(t.createdAt).getTime();
      if (!t.createdAt || isNaN(ms) || ms < cutoff) continue;
      feed.push({
        id: t.id,
        title: t.title,
        createdAt: t.createdAt,
        forumId: LATEST_SOURCES[i].forumId,
        lang: LATEST_SOURCES[i].lang,
        groupLabel: LATEST_SOURCES[i].groupLabel,
        forumLabel: LATEST_SOURCES[i].forumLabel,
      });
    }
  }

  // The 1.0 patch notes exist both on pathofexile2.com and the legacy PoE2
  // forum. Prefer the new site when the same title appears on both.
  const deduped: FeedThread[] = [];
  for (const item of feed) {
    const itemMs = new Date(item.createdAt).getTime();
    const duplicate = deduped.findIndex((kept) => {
      if (item.groupLabel !== "PoE2" || kept.groupLabel !== "PoE2") return false;
      if (kept.title.trim().toLowerCase() !== item.title.trim().toLowerCase()) return false;
      if (item.id.startsWith("poe2-") === kept.id.startsWith("poe2-")) return false;
      return Math.abs(new Date(kept.createdAt).getTime() - itemMs) < 7 * 24 * 60 * 60 * 1000;
    });
    if (duplicate === -1) {
      deduped.push(item);
    } else if (item.id.startsWith("poe2-")) {
      deduped[duplicate] = item;
    }
  }

  deduped.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return deduped;
});

const ThreadContentSchema = object({
  threadId: pipe(string(), minLength(1)),
  lang: fallback(picklist(["en", "ru"]), "en"),
});

export interface ThreadCommentsPage {
  comments: Poe2Comment[];
  /** Total number of top-level comments on the post. */
  total: number;
  hasMore: boolean;
  /** Top-level offset to pass to the next request. */
  nextOffset: number;
}

async function fetchPoe2Comments(postId: string, offset: number): Promise<ThreadCommentsPage> {
  const url = `${POE2_API_BASE}/posts/${postId}/comments?limit=${POE2_COMMENTS_LIMIT}&offset=${offset}`;
  const cache = await caches.open(CACHE_NAMES.comments);

  const cached = await cache.match(url);
  if (cached) {
    const json = (await cached.json()) as ThreadCommentsPage;
    console.log(`[comments-cache] HIT ${stripHost(url)}`);
    return json;
  }

  console.log(`[comments-cache] MISS ${stripHost(url)}`);
  const raw = await fetchPoe2Json(url);
  const page = parsePoe2Comments(raw, offset);
  const payload: ThreadCommentsPage = { ...page, nextOffset: offset + page.comments.length };
  const cachedRes = new Response(JSON.stringify(payload), {
    headers: { "Cache-Control": cacheControl(CACHE_TTL.comments) },
  });
  await cache.put(url, cachedRes);
  console.log(`[comments-cache] STORE ${stripHost(url)} (${page.comments.length} roots)`);
  return payload;
}

const ThreadCommentsSchema = object({
  threadId: pipe(string(), minLength(1)),
  offset: pipe(number(), integer(), minValue(0)),
});

export const getThreadCommentsFn = createServerFn({ method: "GET" })
  .validator(ThreadCommentsSchema)
  .handler(async ({ data }) => {
    const postId = data.threadId.match(/^poe2-(\d+)$/)?.[1];
    if (!postId) throw new Error(`Comments are only available for PoE2 threads: ${data.threadId}`);
    return fetchPoe2Comments(postId, data.offset);
  });

export const getThreadContentFn = createServerFn({ method: "GET" })
  .validator(ThreadContentSchema)
  .handler(async ({ data }) => {
    if (data.threadId.startsWith("poe2-")) {
      return fetchPoe2ThreadContent(data.threadId, data.lang);
    }

    const url = `${FORUM_BASES.en}/view-thread/${data.threadId}`;
    const cache = await caches.open(CACHE_NAMES.thread);

    const cached = await cache.match(url);
    if (cached) {
      const json: Record<string, unknown> = await cached.json();
      console.log(`[thread-cache] HIT ${stripHost(url)} (${String(json.content).length} B)`);
      return {
        content: json.content as string,
        toc: json.toc as TocItem[],
        forumUrl: url,
        subforumId: (json.subforumId as string) ?? null,
        subforumName: (json.subforumName as string) ?? null,
        title: (json.title as string) ?? null,
      };
    }

    console.log(`[thread-cache] MISS ${stripHost(url)}`);
    const raw = await fetchForumHtml(url);
    const { html: content, toc, subforumId, subforumName, title } = cleanThreadHtml(raw);
    const cachedRes = new Response(
      JSON.stringify({ content, toc, subforumId, subforumName, title }),
      {
        headers: { "Cache-Control": cacheControl(CACHE_TTL.threadContent) },
      },
    );
    await cache.put(url, cachedRes);
    console.log(`[thread-cache] STORE ${stripHost(url)} (${content.length} B)`);
    return { content, toc, forumUrl: url, subforumId, subforumName, title };
  });
