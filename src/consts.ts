/**
 * Bump when the parser or cached payload shape changes. Every cache name is
 * suffixed with it, so a bump abandons forum, thread and SSR entries at once.
 */
export const CACHE_VERSION = 20;

/** Cache lifetimes in seconds. Set a value to 1 while testing cache misses. */
export const CACHE_TTL = {
  /** Parsed forum listings: home/latest feed and /forum pages. */
  forumListing: 60,
  /** Parsed thread content (HTML + TOC). */
  threadContent: 300, //7200,
  /** Parsed pages of PoE2 post comments. */
  comments: 300,
  /** Server-rendered /thread/:id HTML. */
  ssrPage: 30,
} as const;

/** Versioned Cache API bucket names. */
export const CACHE_NAMES = {
  /** Parsed forum listings: home/latest feed, /forum pages, /api/threads. */
  forum: `parsed-forum-v${CACHE_VERSION}`,
  /** Parsed thread content (HTML + TOC). */
  thread: `parsed-thread-v${CACHE_VERSION}`,
  /** Parsed pages of PoE2 post comments. */
  comments: `parsed-comments-v${CACHE_VERSION}`,
  /** Server-rendered /thread/:id HTML. */
  ssr: `ssr-v${CACHE_VERSION}`,
};

/** Builds the Cache-Control header used for Cache API entries. */
export const cacheControl = (seconds: number) => `public, s-maxage=${seconds}`;

export const PATCH_NOTES_0_5_EN_THREAD_ID = "3932540";
export const PATCH_NOTES_0_5_RU_THREAD_ID = "3932617";
export const PATCH_NOTES_0_5_THREAD_IDS = [
  PATCH_NOTES_0_5_EN_THREAD_ID,
  PATCH_NOTES_0_5_RU_THREAD_ID,
] as const;

export const PATCH_NOTES_THREAD_IDS = {
  "0.5.0_EN": PATCH_NOTES_0_5_EN_THREAD_ID,
  "0.5.0_RU": PATCH_NOTES_0_5_RU_THREAD_ID,
  "0.5.1_EN": "3949197",
  "0.5.1_RU": "3949224",
  "0.5.2_EN": "3960375",
  "0.5.2_RU": "3960420",
  "0.5.3_EN": "3968601",
} as const;
