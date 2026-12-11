import handler from "@tanstack/react-start/server-entry";
import { getSubforumThreads } from "./api/threads";
import { CACHE_NAMES, CACHE_TTL, cacheControl } from "./consts";

export default {
  async fetch(request: Request, _env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/threads") {
      return getSubforumThreads(url);
    }

    if (import.meta.env.PROD && request.method === "GET" && url.pathname.startsWith("/thread/")) {
      const cache = await caches.open(CACHE_NAMES.ssr);
      // `lang` changes the rendered breadcrumb, so it must be part of the key.
      const cacheKey = url.origin + url.pathname + url.search;

      const cached = await cache.match(cacheKey);
      if (cached) {
        console.log("[ssr-cache] HIT", url.pathname);
        return cached;
      }

      console.log("[ssr-cache] MISS", url.pathname);
      const response = await handler.fetch(request);
      if (response.status === 200) {
        const body = await response.clone().text();
        const cachedRes = new Response(body, response);
        cachedRes.headers.set("Cache-Control", cacheControl(CACHE_TTL.ssrPage));
        await cache.put(cacheKey, cachedRes);
        console.log("[ssr-cache] STORE", url.pathname, body.length);
      }
      return response;
    }

    return handler.fetch(request);
  },
};
