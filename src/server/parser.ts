import { parse, type HTMLElement } from "node-html-parser";

const IMAGE_MAP: Record<string, string> = {
  "https://web.poecdn.com/public/news/2026-05-22/RotAInfographic.png": "/img/RotAInfographic.webp",
  "https://web.poecdn.com/public/news/2026-11-09/POE1/Infographic/CovensofUmbra_Infographic.png":
    "/img/3_30/CovensofUmbra_Infographic.webp",
  "https://web.poecdn.com/public/news/2026-07-17/CurseoftheAllflame_Content.png":
    "/img/3_29/CurseoftheAllflame_Content.webp",
  "https://web.poecdn.com/public/news/2026-07-14/LeftReliqaurianAsendancy.jpg":
    "/img/3_29/LeftReliqaurianAsendancy.webp",
  "https://web.poecdn.com/public/news/2026-07-14/TopReliqaurianAsendancy.jpg":
    "/img/3_29/TopReliqaurianAsendancy.webp",
  "https://web.poecdn.com/public/news/2026-07-14/RightReliqaurianAsendancy.jpg":
    "/img/3_29/RightReliqaurianAsendancy.webp",
  "https://web.poecdn.com/public/news/2026-07-14/BottomReliqaurianAsendancy.jpg":
    "/img/3_29/BottomReliqaurianAsendancy.webp",
};

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

// The forum authors mark the "Updates to Patch Notes" section as a subheading,
// which would make it look like a child of the section above it in the TOC.
// It is a top-level section, so promote it to the level used by the other
// top-level sections.
const TOP_LEVEL_TOC_HEADINGS = new Set(["updatedpatchnotes", "updatestopatchnotes"]);

function tocLevel(text: string, level: number): number {
  const key = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  return TOP_LEVEL_TOC_HEADINGS.has(key) ? 2 : level;
}

export function cleanThreadHtml(raw: string): {
  html: string;
  toc: TocItem[];
  subforumId: string | null;
  subforumName: string | null;
  title: string | null;
} {
  const root = parse(raw);
  const post = root.querySelector("tr.newsPost") ?? root.querySelector("tr.staff") ?? null;
  if (!post) return { html: "", toc: [], subforumId: null, subforumName: null, title: null };

  const breadcrumbLink = root.querySelector('div.breadcrumb a[href*="view-forum"]');
  const subforumId =
    breadcrumbLink?.getAttribute("href")?.match(/view-forum\/([^/?#]+)/)?.[1] ?? null;
  const subforumName = breadcrumbLink?.text?.trim() ?? null;

  post.querySelectorAll(".posted-by").forEach((el) => el.remove());

  const contentEl = post.querySelector(".content") || post.querySelector("td:last-child") || post;
  const pageTitle = root.querySelector("title")?.text?.trim() ?? "";
  const title =
    (pageTitle
      ? pageTitle
          .replace(/\s*[-–—]\s*Forum\s*[-–—]\s*Path of Exile\s*$/i, "")
          .replace(/\s*[-–—]\s*Path of Exile\s*$/i, "")
          .replace(/^[^-]+[-–—]\s*/, "")
          .trim()
      : "") ||
    contentEl.querySelector("h1")?.text?.trim() ||
    contentEl.querySelector("h2")?.text?.trim() ||
    null;

  contentEl.querySelectorAll("style, script").forEach((el) => el.remove());

  const toc: TocItem[] = [];
  const tocIds = new Set<string>();

  // The forum wraps each section in a container that already has an anchor id,
  // which usually matches the slug of its heading. Move that id to the heading
  // so we don't emit duplicate ids (and so scroll offsets apply to the heading).
  const claimedIds = new Map<string, HTMLElement>();
  contentEl.querySelectorAll("[id]").forEach((el) => {
    const id = el.getAttribute("id");
    if (!id || /^h[1-4]$/i.test(el.tagName)) return;
    claimedIds.set(id, el);
  });
  function claimId(el: HTMLElement, id: string) {
    if (id !== "top") {
      const existing = claimedIds.get(id);
      if (existing && existing !== el) existing.removeAttribute("id");
    }
    el.setAttribute("id", id);
    claimedIds.set(id, el);
  }

  contentEl.querySelectorAll("h1,h2,h3,h4,a,img,strong").forEach((el) => {
    const tag = el.tagName.toLowerCase();
    const keep = new Set<string>();

    if (/^h[1-4]$/.test(tag)) {
      const text = el.text.trim();
      if (!text) return;
      const id = slugify(text);
      if (id === "tableofcontents" || id === "содержание" || tocIds.has(id)) return;
      claimId(el, id);
      keep.add("id");
      tocIds.add(id);
      toc.push({ id, text, level: tocLevel(text, Number(tag[1])) });
    }

    if (tag === "strong") {
      const text = el.text.trim();
      if (!text) return;
      const p = el.parentNode;
      if (!p) return;
      const parentClass = p.getAttribute("class") ?? "";
      const isHeading =
        (p.tagName === "P" && p.textContent.trim() === text) || parentClass.includes("content");
      if (!isHeading) return;
      const id = slugify(text);
      if (id === "tableofcontents" || id === "содержание" || tocIds.has(id)) return;
      claimId(el, id);
      keep.add("id");
      tocIds.add(id);
      toc.push({ id, text, level: tocLevel(text, 3) });
    }

    if (el.tagName === "A") keep.add("href");
    if (el.tagName === "IMG") {
      keep.add("src");
      keep.add("alt");
      const src = el.getAttribute("src") ?? "";
      const local = IMAGE_MAP[src];
      if (local) el.setAttribute("src", local);
    }

    for (const key of Object.keys(el.attributes)) {
      if (!keep.has(key)) el.removeAttribute(key);
    }
  });

  const tocHeading = contentEl.querySelector("h3");
  const tocText = tocHeading && tocHeading.text.trim();
  if (tocHeading && (tocText === "Table of Contents" || tocText === "Содержание")) {
    let ul = tocHeading.nextElementSibling;
    while (ul && ul.tagName !== "UL") ul = ul.nextElementSibling;
    if (ul) {
      const contentHeadings = contentEl.querySelectorAll("h1[id],h2[id],h3[id],h4[id]");
      const headingsById = new Map(contentHeadings.map((h) => [h.id, h]));
      const headingsBySlug = new Map<string, (typeof contentHeadings)[number]>();
      for (const h of contentHeadings) {
        const slug = slugify(h.text.trim());
        if (!headingsBySlug.has(slug)) headingsBySlug.set(slug, h);
      }

      const tocLinks = ul.querySelectorAll("a[href^='#']");
      tocLinks.forEach((link) => {
        const hrefId = (link.getAttribute("href") ?? "").slice(1);
        if (!hrefId) return;
        const target =
          headingsById.get(hrefId) ??
          headingsBySlug.get(hrefId) ??
          headingsBySlug.get(slugify(link.text.trim()));
        if (target) link.setAttribute("href", "#" + target.id);
      });
      if (toc.some((t) => t.id === "updatestopatchnotes")) {
        const li = parse(
          '<li><a href="#updatestopatchnotes">Updates to Patch Notes</a></li>',
        ).firstChild;
        if (li) ul.appendChild(li);
      }
    }
  }

  // Remove empty <li>
  contentEl.querySelectorAll("li").forEach((li) => {
    const text = li.text.trim();
    const hasMeaningfulChild = li.querySelector("img, a[href]:not([href='#'])");
    if (!text && !hasMeaningfulChild) li.remove();
  });

  return { html: contentEl.innerHTML, toc, subforumId, subforumName, title };
}

export interface ThreadLink {
  id: string;
  title: string;
  createdAt: string;
  author: string | null;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
  times: "×",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code =
        entity[1].toLowerCase() === "x"
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Strips tags and decodes the handful of entities the forum emits in list text. */
function textFromHtml(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, "")).trim();
}

export function extractForumName(html: string): string | null {
  const breadcrumb = /<div class="breadcrumb">([\s\S]*?)<\/div>/.exec(html);
  if (!breadcrumb) return null;
  const inner = breadcrumb[1];
  const separator = /<span class="separator">[\s\S]*?<\/span>/.exec(inner);
  if (!separator) return textFromHtml(inner) || null;
  return textFromHtml(inner.slice(separator.index + separator[0].length)) || null;
}

export interface ForumListing {
  threads: ThreadLink[];
  forumName: string | null;
  hasNextPage: boolean;
}

const THREAD_ROW_RE = /<td class="thread">([\s\S]*?)<\/td>/g;
const THREAD_TITLE_RE = /<div class="title">\s*<a\b([^>]*)>([\s\S]*?)<\/a>/;
const THREAD_DATE_RE = /<span class="post_date">([\s\S]*?)<\/span>/;
const THREAD_AUTHOR_RE = /class="[^"]*post_by_account[^"]*"[^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>/;
const LISTING_PAGINATION_RE = /<div class="pagination">([\s\S]*?)<\/div>/;

/** The bottom pagination links to the next page only when one exists. */
function listingHasNextPage(html: string, page: number): boolean {
  const pagination = LISTING_PAGINATION_RE.exec(html)?.[1] ?? "";
  return new RegExp(`/page/${page + 1}(?=["'])`).test(pagination);
}

/**
 * Parses a forum listing page without building a DOM. The list markup is
 * simple and stable, and a regex pass is ~30x cheaper than node-html-parser
 * on the 80 KB listing pages (which used to be parsed twice per request).
 */
export function parseForumListing(html: string, lang: Lang = "en", page = 1): ForumListing {
  const threads: ThreadLink[] = [];
  const seen = new Set<string>();

  for (const row of html.matchAll(THREAD_ROW_RE)) {
    const block = row[1];
    const title = THREAD_TITLE_RE.exec(block);
    if (!title) continue;

    const href = /href="([^"]*)"/.exec(title[1])?.[1] ?? "";
    const id = /view-thread\/(\d+)/.exec(href)?.[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const dateStr = textFromHtml(THREAD_DATE_RE.exec(block)?.[1] ?? "").replace(/^,\s*/, "");
    const authorHtml = THREAD_AUTHOR_RE.exec(block)?.[1];

    threads.push({
      id,
      title: textFromHtml(title[2]),
      createdAt: dateStr ? parseForumDate(lang, dateStr) : "",
      author: authorHtml === undefined ? null : textFromHtml(authorHtml) || null,
    });
  }

  return {
    threads,
    forumName: extractForumName(html),
    hasNextPage: listingHasNextPage(html, page),
  };
}

export function parseThreadList(html: string, lang: Lang = "en"): ThreadLink[] {
  return parseForumListing(html, lang).threads;
}

const EN_MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const RU_MONTHS = [
  "янв.",
  "февр.",
  "мар.",
  "апр.",
  "мая",
  "июн.",
  "июл.",
  "авг.",
  "сент.",
  "окт.",
  "нояб.",
  "дек.",
];

export type Lang = "en" | "ru";

// Converts an ISO date string to a relative time label like "3h ago" or "2d ago".
// Runs server-side during SSR; uses the worker's Date.now() so clock skew may
// cause slight inaccuracy vs the user's local time (negligible in production).
export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) return "";
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function parseForumDate(lang: Lang, str: string): string {
  let s = str;

  if (lang === "ru") {
    for (let i = 0; i < RU_MONTHS.length; i++) {
      s = s.replace(RU_MONTHS[i], String(i + 1));
    }
    s = s.replace(" г.", "");
  }

  if (s.startsWith(", ")) {
    s = s.slice(2);
  }

  if (lang === "en") {
    const m = s.match(/^(\w+)\s+(\d+),\s+(\d+),\s+(\d+):(\d+):(\d+)\s+(AM|PM)$/);
    if (!m) return "";
    const month = EN_MONTHS.indexOf(m[1].toLowerCase().slice(0, 3));
    if (month === -1) return "";
    let h = Number(m[4]);
    if (m[7] === "PM" && h < 12) h += 12;
    if (m[7] === "AM" && h === 12) h = 0;
    return new Date(
      Date.UTC(Number(m[3]), month, Number(m[2]), h, Number(m[5]), Number(m[6])),
    ).toISOString();
  }

  const m = s.match(/^(\d+)\s+(\d+)\s+(\d+),\s+(\d+):(\d+):(\d+)$/);
  if (!m) return "";
  return new Date(
    Date.UTC(
      Number(m[3]),
      Number(m[2]) - 1,
      Number(m[1]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6]),
    ),
  ).toISOString();
}

export interface ProseMirrorMark {
  type: string;
  attrs?: Record<string, unknown> | null;
}

export interface ProseMirrorNode {
  type: string;
  attrs?: Record<string, unknown> | null;
  content?: ProseMirrorNode[];
  text?: string;
  marks?: ProseMirrorMark[];
}

/** Reads a JSON object without throwing; other JSON types return null. */
export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNode(value: unknown): ProseMirrorNode | null {
  const record = asRecord(value);
  if (!record || typeof record.type !== "string") return null;
  const attrs = asRecord(record.attrs);
  const marks: ProseMirrorMark[] | undefined = Array.isArray(record.marks)
    ? record.marks.flatMap((mark): ProseMirrorMark[] => {
        const m = asRecord(mark);
        if (!m || typeof m.type !== "string") return [];
        return [{ type: m.type, attrs: asRecord(m.attrs) }];
      })
    : undefined;
  return {
    type: record.type,
    attrs,
    content: Array.isArray(record.content)
      ? record.content
          .map((child) => asNode(child))
          .filter((child): child is ProseMirrorNode => child !== null)
      : undefined,
    text: typeof record.text === "string" ? record.text : undefined,
    marks,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(value: unknown): string | null {
  const href = typeof value === "string" ? value.trim() : "";
  if (!href) return null;
  return /^(https?:\/\/|mailto:|\/|#)/i.test(href) ? href : null;
}

function safeImageSrc(value: unknown): string | null {
  const src = typeof value === "string" ? value.trim() : "";
  if (!src) return null;
  return /^(https?:\/\/|\/\/|\/)/i.test(src) ? src : null;
}

function textAlignAttr(attrs: Record<string, unknown> | null | undefined): string {
  const align = typeof attrs?.textAlign === "string" ? attrs.textAlign : "";
  return ["left", "center", "right", "justify"].includes(align)
    ? ` style="text-align:${align}"`
    : "";
}

function nodeText(node: ProseMirrorNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return " ";
  return (node.content ?? []).map(nodeText).join("");
}

function renderMarks(html: string, marks: ProseMirrorMark[] | undefined): string {
  for (const mark of marks ?? []) {
    switch (mark.type) {
      case "bold":
        html = `<strong>${html}</strong>`;
        break;
      case "italic":
        html = `<em>${html}</em>`;
        break;
      case "underline":
        html = `<u>${html}</u>`;
        break;
      case "strike":
        html = `<s>${html}</s>`;
        break;
      case "code":
        html = `<code>${html}</code>`;
        break;
      case "highlight":
        html = `<mark>${html}</mark>`;
        break;
      case "subscript":
        html = `<sub>${html}</sub>`;
        break;
      case "superscript":
        html = `<sup>${html}</sup>`;
        break;
      case "link": {
        const href = safeHref(mark.attrs?.href);
        if (href) {
          html = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer nofollow">${html}</a>`;
        }
        break;
      }
    }
  }
  return html;
}

interface ProseMirrorRenderContext {
  toc: TocItem[];
  usedIds: Set<string>;
}

function claimHeadingId(ctx: ProseMirrorRenderContext, text: string, preferred: unknown): string {
  const preferredText = typeof preferred === "string" ? preferred.trim() : "";
  const base = preferredText || slugify(text) || "section";
  let id = base;
  let n = 2;
  while (ctx.usedIds.has(id)) id = `${base}-${n++}`;
  ctx.usedIds.add(id);
  return id;
}

function renderProseMirrorNode(node: ProseMirrorNode, ctx: ProseMirrorRenderContext): string {
  switch (node.type) {
    case "text":
      return renderMarks(escapeHtml(node.text ?? ""), node.marks);
    case "paragraph": {
      const inner = (node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("");
      return `<p${textAlignAttr(node.attrs)}>${inner}</p>`;
    }
    case "heading": {
      const text = nodeText(node).trim();
      if (!text) return "";
      const level = Math.min(4, Math.max(1, Number(node.attrs?.level) || 2));
      const id = claimHeadingId(ctx, text, node.attrs?.id);
      const normalized = slugify(text);
      if (normalized !== "tableofcontents" && normalized !== "содержание") {
        ctx.toc.push({ id, text, level: tocLevel(text, level) });
      }
      const inner = (node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("");
      return `<h${level} id="${escapeHtml(id)}"${textAlignAttr(node.attrs)}>${inner}</h${level}>`;
    }
    case "hardBreak":
      return "<br>";
    case "bulletList":
      return `<ul>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</ul>`;
    case "orderedList": {
      const start = Number(node.attrs?.start);
      const startAttr = Number.isFinite(start) && start > 1 ? ` start="${start}"` : "";
      return `<ol${startAttr}>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</ol>`;
    }
    case "listItem":
      return `<li>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</li>`;
    case "blockquote":
      return `<blockquote>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</blockquote>`;
    case "codeBlock": {
      const language = typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
      const className = language ? ` class="language-${escapeHtml(language)}"` : "";
      return `<pre><code${className}>${escapeHtml(nodeText(node))}</code></pre>`;
    }
    case "horizontalRule":
      return "<hr>";
    case "spoiler": {
      const inner = (node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("");
      return `<details class="spoiler"><summary>Spoiler</summary><div class="spoiler-content">${inner}</div></details>`;
    }
    case "image": {
      const src = safeImageSrc(node.attrs?.src);
      if (!src) return "";
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const title = typeof node.attrs?.title === "string" ? node.attrs.title : "";
      const width = Number(node.attrs?.width);
      const height = Number(node.attrs?.height);
      const size =
        (Number.isFinite(width) && width > 0 ? ` width="${width}"` : "") +
        (Number.isFinite(height) && height > 0 ? ` height="${height}"` : "");
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${titleAttr}${size} loading="lazy">`;
    }
    case "datetime": {
      const date = typeof node.attrs?.date === "string" ? node.attrs.date : "";
      const parsed = new Date(date);
      if (isNaN(parsed.getTime())) return "";
      const timeZone =
        typeof node.attrs?.timeZone === "string"
          ? node.attrs.timeZone
          : typeof node.attrs?.timezone === "string"
            ? node.attrs.timezone
            : undefined;
      let label: string;
      try {
        label = parsed.toLocaleString("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone,
        });
      } catch {
        label = parsed.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
      }
      return `<time datetime="${escapeHtml(parsed.toISOString())}">${escapeHtml(label)}</time>`;
    }
    case "youtube":
    case "youtubeVideo": {
      const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
      const videoId = src.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1];
      if (!videoId) return "";
      return `<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}" loading="lazy" allowfullscreen></iframe></div>`;
    }
    case "table":
      return `<table><tbody>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</tbody></table>`;
    case "tableRow":
      return `<tr>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</tr>`;
    case "tableHeader":
    case "tableCell": {
      const tag = node.type === "tableHeader" ? "th" : "td";
      const colspan = Number(node.attrs?.colspan);
      const rowspan = Number(node.attrs?.rowspan);
      const span =
        (Number.isFinite(colspan) && colspan > 1 ? ` colspan="${colspan}"` : "") +
        (Number.isFinite(rowspan) && rowspan > 1 ? ` rowspan="${rowspan}"` : "");
      return `<${tag}${span}>${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</${tag}>`;
    }
    case "taskList":
      return `<ul class="task-list">${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</ul>`;
    case "taskItem": {
      const checked = node.attrs?.checked === true ? " checked" : "";
      return `<li class="task-list-item"><input type="checkbox" disabled${checked}> ${(node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("")}</li>`;
    }
    case "mention": {
      const label =
        typeof node.attrs?.label === "string"
          ? node.attrs.label
          : typeof node.attrs?.id === "string"
            ? node.attrs.id
            : "";
      return label ? `<span class="mention">@${escapeHtml(label)}</span>` : "";
    }
    default:
      return (node.content ?? []).map((child) => renderProseMirrorNode(child, ctx)).join("");
  }
}

export function proseMirrorToHtml(doc: ProseMirrorNode): { html: string; toc: TocItem[] } {
  const ctx: ProseMirrorRenderContext = { toc: [], usedIds: new Set() };
  const html = (doc.content ?? []).map((node) => renderProseMirrorNode(node, ctx)).join("");
  return { html, toc: ctx.toc };
}

/** Renders a ProseMirror document from an API JSON field, or empty output when absent. */
export function parseProseMirrorContent(value: unknown): { html: string; toc: TocItem[] } {
  const node = asNode(value);
  return node ? proseMirrorToHtml(node) : { html: "", toc: [] };
}

function parseIsoDate(value: unknown): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  return isNaN(date.getTime()) ? "" : date.toISOString();
}

export interface Poe2Post {
  title: string | null;
  html: string;
  toc: TocItem[];
  subforumId: string | null;
  subforumName: string | null;
}

export function parsePoe2Post(json: unknown): Poe2Post {
  const root = asRecord(json);
  if (!root) return { title: null, html: "", toc: [], subforumId: null, subforumName: null };
  const data = asRecord(root.data) ?? root;
  const { html, toc } = parseProseMirrorContent(data.content);
  const title = typeof data.title === "string" ? data.title.trim() || null : null;

  const tags = Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [];
  const tag = asRecord(tags[0]);
  const tagId = typeof tag?.id === "string" ? tag.id : null;
  const tagTitle = typeof tag?.title === "string" ? tag.title : null;

  return {
    title,
    html,
    toc,
    subforumId: tagId ? `poe2-${tagId}` : null,
    subforumName: tagTitle,
  };
}

/** Reads the total number of posts matching the listing query, if the API reports it. */
export function parsePoe2PageTotal(json: unknown): number | null {
  const root = asRecord(json);
  const meta = asRecord(root?.meta);
  const pagination = asRecord(meta?.pagination);
  const total = pagination?.total;
  return typeof total === "number" && Number.isFinite(total) ? total : null;
}

export function parsePoe2ThreadList(json: unknown): ThreadLink[] {
  const root = asRecord(json);
  if (!root) return [];
  const items = Array.isArray(root.data) ? root.data : [];
  const seen = new Set<string>();

  return items
    .map((value): ThreadLink | null => {
      const item = asRecord(value);
      if (!item) return null;
      const rawId = item.id;
      const id = typeof rawId === "number" || typeof rawId === "string" ? String(rawId) : "";
      const title = typeof item.title === "string" ? item.title.trim() : "";
      if (!id || !title || seen.has(id)) return null;
      seen.add(id);
      const author = asRecord(item.author);
      return {
        id: `poe2-${id}`,
        title,
        createdAt: parseIsoDate(item.createTime),
        author: typeof author?.name === "string" ? author.name : null,
      };
    })
    .filter((item): item is ThreadLink => item !== null);
}
