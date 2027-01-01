import { asRecord, parseProseMirrorContent } from "~/server/parser";

export interface Poe2Comment {
  id: number;
  depth: number;
  author: string;
  authorStaff: boolean;
  authorAvatar: string;
  createdAt: string;
  votes: number;
  deleted: boolean;
  html: string;
  replies: Poe2Comment[];
}

export interface Poe2CommentsPage {
  comments: Poe2Comment[];
  /** Total number of top-level comments on the post. */
  total: number;
  hasMore: boolean;
}

const ISO_LOCAL = /^\d{4}-\d{2}-\d{2}[T ]\d{1,2}:\d{2}/;
const ZONE_SUFFIX = /(?:z|[+-]\d{2}:?\d{2})$/i;

function toIso(value: unknown): string {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  if (!raw) return "";

  // `new Date` treats a date-time without a zone as the runtime's local time.
  // The community API is UTC, so make a missing zone explicit instead of
  // depending on the worker's timezone.
  const normalized =
    ISO_LOCAL.test(raw) && !ZONE_SUFFIX.test(raw) ? `${raw.replace(" ", "T")}Z` : raw;

  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function parseId(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

function parseImageUrl(value: unknown): string {
  const url = typeof value === "string" ? value.trim() : "";
  return /^(https?:\/\/|\/\/|\/)/i.test(url) ? url : "";
}

function parseComment(value: unknown): Poe2Comment | null {
  const item = asRecord(value);
  if (!item) return null;

  const id = parseId(item.id);
  if (!Number.isFinite(id)) return null;

  const author = asRecord(item.author);
  const replies = Array.isArray(item.comments)
    ? item.comments.map(parseComment).filter((reply): reply is Poe2Comment => reply !== null)
    : [];

  return {
    id,
    depth: typeof item.depth === "number" ? item.depth : 0,
    author: typeof author?.name === "string" ? author.name : "",
    authorStaff: author?.staff === true,
    authorAvatar: parseImageUrl(author?.avatar),
    createdAt: toIso(item.createTime),
    votes: typeof item.voteCount === "number" ? item.voteCount : 0,
    deleted: item.deleted === true,
    html: parseProseMirrorContent(item.content).html,
    replies,
  };
}

/**
 * Parses one page of `pathofexile2.com` comments.
 *
 * `offset` is the top-level offset that was requested. The API reports the
 * total number of top-level comments, so `hasMore` is derived from that rather
 * than from `currentPage`/`totalPages` (the API returns 30 items per call while
 * its metadata claims `perPage: 20`).
 */
export function parsePoe2Comments(json: unknown, offset = 0): Poe2CommentsPage {
  const root = asRecord(json);
  const items = Array.isArray(root?.data) ? root.data : [];
  const comments = items
    .map(parseComment)
    .filter((comment): comment is Poe2Comment => comment !== null);

  const meta = asRecord(root?.meta);
  const pagination = asRecord(meta?.pagination);
  const total =
    typeof pagination?.total === "number" && Number.isFinite(pagination.total)
      ? pagination.total
      : comments.length;

  return {
    comments,
    total,
    hasMore: offset + comments.length < total,
  };
}
