import { describe, it, expect } from "vitest";
import { parsePoe2Comments } from "./parser";

const content = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const PAGE = {
  data: [
    {
      id: 3971,
      depth: 0,
      author: {
        name: "Edinorozhekk#1075",
        staff: false,
        avatar: "https://web.poecdn.com/avatar.png",
      },
      createTime: "2026-12-11T08:00:00+00:00",
      voteCount: 1,
      deleted: false,
      content: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "А новички?" }] },
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "ссылка",
                marks: [{ type: "link", attrs: { href: "https://pathofexile2.com" } }],
              },
              { type: "image", attrs: { src: "https://web.poecdn.com/img.png", alt: "Art" } },
            ],
          },
        ],
      },
      comments: [
        {
          id: 3988,
          depth: 1,
          author: { name: "Telli61rus#7470", staff: true },
          createTime: "2026-12-11T08:10:00+00:00",
          voteCount: 3,
          deleted: false,
          content: content("да наврное уже"),
          comments: [
            {
              id: 3990,
              depth: 2,
              author: { name: "Edinorozhekk#1075", staff: false },
              createTime: "2026-12-11T08:20:00+00:00",
              voteCount: 0,
              deleted: false,
              content: content("В стиме нельзя"),
              comments: [],
            },
          ],
        },
      ],
    },
    {
      id: 4001,
      depth: 0,
      author: { name: "Deleted user", staff: false },
      createTime: "2026-12-11T09:00:00+00:00",
      voteCount: 0,
      deleted: true,
      content: { type: "doc", content: [] },
      comments: [],
    },
  ],
  meta: { pagination: { count: 30, total: 2, currentPage: 1, perPage: 20, totalPages: 1 } },
};

describe("parsePoe2Comments", () => {
  it("parses top-level comments and nested replies", () => {
    const page = parsePoe2Comments(PAGE);

    expect(page.total).toBe(2);
    expect(page.hasMore).toBe(false);
    expect(page.comments).toHaveLength(2);

    const [first, second] = page.comments;
    expect(first).toMatchObject({
      id: 3971,
      depth: 0,
      author: "Edinorozhekk#1075",
      authorStaff: false,
      authorAvatar: "https://web.poecdn.com/avatar.png",
      createdAt: "2026-12-11T08:00:00.000Z",
      votes: 1,
      deleted: false,
    });
    expect(first.html).toContain("А новички?");
    expect(first.replies).toHaveLength(1);

    const reply = first.replies[0];
    expect(reply).toMatchObject({
      id: 3988,
      depth: 1,
      author: "Telli61rus#7470",
      authorStaff: true,
      createdAt: "2026-12-11T08:10:00.000Z",
      votes: 3,
    });
    expect(reply.replies[0]).toMatchObject({ id: 3990, depth: 2 });
    expect(second).toMatchObject({ id: 4001, deleted: true, html: "" });
  });

  it("renders ProseMirror links and images like post bodies", () => {
    const html = parsePoe2Comments(PAGE).comments[0].html;

    expect(html).toContain('<a href="https://pathofexile2.com" target="_blank"');
    expect(html).toContain('src="https://web.poecdn.com/img.png"');
    expect(html).toContain('alt="Art"');
  });

  it("derives hasMore from the requested offset and reported total", () => {
    const twoOfFour = { data: PAGE.data, meta: { pagination: { total: 4 } } };

    expect(parsePoe2Comments(twoOfFour, 0).hasMore).toBe(true);
    expect(parsePoe2Comments(twoOfFour, 1).hasMore).toBe(true);
    expect(parsePoe2Comments(twoOfFour, 2).hasMore).toBe(false);
  });

  it("falls back to the returned count when pagination is missing", () => {
    const page = parsePoe2Comments({ data: PAGE.data });

    expect(page.total).toBe(2);
    expect(page.hasMore).toBe(false);
  });

  it("normalizes timestamps to UTC regardless of the runtime timezone", () => {
    const comment = (id: number, createTime: string) => ({
      id,
      depth: 0,
      author: { name: "a" },
      createTime,
      voteCount: 0,
      deleted: false,
      content: content("x"),
      comments: [],
    });

    const withOffset = parsePoe2Comments({
      data: [comment(1, "2026-12-11T11:00:00+03:00")],
    });
    expect(withOffset.comments[0].createdAt).toBe("2026-12-11T08:00:00.000Z");

    const withoutZone = parsePoe2Comments({
      data: [comment(2, "2026-12-11T08:00:00")],
    });
    expect(withoutZone.comments[0].createdAt).toBe("2026-12-11T08:00:00.000Z");
  });

  it("skips malformed comments", () => {
    const page = parsePoe2Comments({
      data: [null, "nope", { id: null }, { id: "" }, { id: "abc" }, { id: 7 }],
      meta: { pagination: { total: 1 } },
    });

    expect(page.comments).toHaveLength(1);
    expect(page.comments[0]).toMatchObject({
      id: 7,
      author: "",
      authorAvatar: "",
      createdAt: "",
      html: "",
      deleted: false,
      votes: 0,
      depth: 0,
      replies: [],
    });
  });
});
