import { describe, it, expect } from "vitest";
import {
  cleanThreadHtml,
  parseForumDate,
  parsePoe2Post,
  parsePoe2ThreadList,
  proseMirrorToHtml,
  type ProseMirrorNode,
} from "./parser";

describe("cleanThreadHtml", () => {
  function tocHrefs(html: string): Record<string, string> {
    const hrefs: Record<string, string> = {};
    for (const m of html.matchAll(/<a href="(#[^"]*)">([^<]*)<\/a>/g)) hrefs[m[2]] = m[1];
    return hrefs;
  }

  it("maps table of contents links by target instead of position", () => {
    const raw = `
      <table><tr class="newsPost"><td><div class="content"><div id="top" class="lbox-container">
        <div class="box-content">
          <h2>Content Update 3.30.0 — Path of Exile: Covens of Umbra</h2>
          <h3>Table of Contents</h3>
          <ul>
            <li><a href="#alphachanges">Alpha Changes</a></li>
            <li><a href="#betachanges">Beta Changes</a></li>
          </ul>
          <div id="alphachanges">
            <h3>Alpha Changes</h3>
            <p>Alpha body</p>
          </div>
          <h3>Unlisted Subheading</h3>
          <p>Unlisted body</p>
          <h3>Beta Changes</h3>
          <p>Beta body</p>
        </div>
      </div></div></td></tr></table>`;
    const { html, toc } = cleanThreadHtml(raw);
    expect(toc.map((t) => t.id)).toEqual([
      "contentupdate3.30.0—pathofexile:covensofumbra",
      "alphachanges",
      "unlistedsubheading",
      "betachanges",
    ]);
    expect(tocHrefs(html)).toMatchObject({
      "Alpha Changes": "#alphachanges",
      "Beta Changes": "#betachanges",
    });
    // The section wrapper's id must move to the heading rather than be duplicated.
    expect(html.match(/id="alphachanges"/g)).toHaveLength(1);
    expect(html).toContain('<h3 id="alphachanges">Alpha Changes</h3>');
  });

  it("resolves table of contents links by their text when the fragment differs", () => {
    const raw = `
      <table><tr class="newsPost"><td><div class="content">
        <h3>Table of Contents</h3>
        <ul>
          <li><a href="#old-anchor">Skill Gem Changes</a></li>
        </ul>
        <h3>Skill Gem Changes</h3>
        <p>Body</p>
      </div></td></tr></table>`;
    const { html } = cleanThreadHtml(raw);
    expect(tocHrefs(html)["Skill Gem Changes"]).toBe("#skillgemchanges");
  });

  it("treats updates to patch notes as its own top-level section", () => {
    const raw = `
      <table><tr class="newsPost"><td><div class="content">
        <h2>Content Update 0.5.0</h2>
        <h3>Bug Fixes</h3>
        <p>Body</p>
        <h3>Updates to Patch Notes</h3>
        <p>Updates</p>
      </div></td></tr></table>`;
    const { toc } = cleanThreadHtml(raw);
    expect(toc.map((item) => [item.text, item.level])).toEqual([
      ["Content Update 0.5.0", 2],
      ["Bug Fixes", 3],
      ["Updates to Patch Notes", 2],
    ]);
  });
});

describe("parseForumDate", () => {
  describe("en", () => {
    it("parses standard format", () => {
      expect(parseForumDate("en", "Jun 1, 2026, 12:47:06 PM")).toBe("2026-06-01T12:47:06.000Z");
    });

    it("parses with leading comma-space prefix", () => {
      expect(parseForumDate("en", ", May 8, 2024, 4:37:26 PM")).toBe("2024-05-08T16:37:26.000Z");
    });

    it("parses midnight AM", () => {
      expect(parseForumDate("en", "Jan 1, 2025, 12:00:00 AM")).toBe("2025-01-01T00:00:00.000Z");
    });

    it("parses noon PM", () => {
      expect(parseForumDate("en", "Dec 31, 2024, 12:00:00 PM")).toBe("2024-12-31T12:00:00.000Z");
    });

    it("parses single-digit day and hour", () => {
      expect(parseForumDate("en", "Mar 5, 2023, 9:05:03 AM")).toBe("2023-03-05T09:05:03.000Z");
    });

    it("parses February in non-leap year", () => {
      expect(parseForumDate("en", "Feb 28, 2023, 1:00:00 PM")).toBe("2023-02-28T13:00:00.000Z");
    });

    it("parses February 29 in leap year", () => {
      expect(parseForumDate("en", "Feb 29, 2024, 1:00:00 PM")).toBe("2024-02-29T13:00:00.000Z");
    });

    it("returns empty for invalid month", () => {
      expect(parseForumDate("en", "Xxx 1, 2024, 1:00:00 PM")).toBe("");
    });

    it("returns empty for garbage string", () => {
      expect(parseForumDate("en", "not a date")).toBe("");
    });
  });

  describe("ru", () => {
    it("parses standard format with мая", () => {
      expect(parseForumDate("ru", "31 мая 2026 г., 10:22:41")).toBe("2026-05-31T10:22:41.000Z");
    });

    it("parses with марта (мар. abbreviated)", () => {
      expect(parseForumDate("ru", "26 мар. 2024 г., 5:10:44")).toBe("2024-03-26T05:10:44.000Z");
    });

    it("parses with leading comma-space prefix", () => {
      expect(parseForumDate("ru", ", 31 мая 2026 г., 10:22:41")).toBe("2026-05-31T10:22:41.000Z");
    });

    it("parses single-digit day and hour", () => {
      expect(parseForumDate("ru", "1 янв. 2025 г., 9:05:03")).toBe("2025-01-01T09:05:03.000Z");
    });

    it("parses all months", () => {
      const months = [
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
      for (let i = 0; i < months.length; i++) {
        const got = parseForumDate("ru", `15 ${months[i]} 2025 г., 0:00:00`);
        expect(got).toBe(`2025-${String(i + 1).padStart(2, "0")}-15T00:00:00.000Z`);
      }
    });

    it("returns empty for garbage string", () => {
      expect(parseForumDate("ru", "не дата")).toBe("");
    });
  });
});

describe("proseMirrorToHtml", () => {
  const doc: ProseMirrorNode = {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: "Content Update 1.0.0", marks: [{ type: "bold" }] }],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Alpha & " },
          { type: "text", text: "<unsafe>", marks: [{ type: "bold" }] },
          { type: "hardBreak" },
          {
            type: "text",
            text: "site",
            marks: [{ type: "link", attrs: { href: "https://pathofexile2.com" } }],
          },
        ],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }],
          },
        ],
      },
      {
        type: "image",
        attrs: { src: " https://web.poecdn.com/img.png ", alt: "Art" },
      },
    ],
  };

  it("renders headings, marks, lists and images", () => {
    const { html, toc } = proseMirrorToHtml(doc);
    expect(toc).toEqual([{ id: "contentupdate1.0.0", text: "Content Update 1.0.0", level: 1 }]);
    expect(html).toContain(
      '<h1 id="contentupdate1.0.0"><strong>Content Update 1.0.0</strong></h1>',
    );
    expect(html).toContain("Alpha &amp; <strong>&lt;unsafe&gt;</strong><br>");
    expect(html).toContain('<a href="https://pathofexile2.com" target="_blank"');
    expect(html).toContain("<ul><li><p>One</p></li></ul>");
    expect(html).toContain('src="https://web.poecdn.com/img.png"');
    expect(html).toContain('alt="Art"');
  });

  it("drops unsafe links and image URLs", () => {
    const { html } = proseMirrorToHtml({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "click",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
            { type: "image", attrs: { src: "javascript:alert(1)" } },
          ],
        },
      ],
    });
    expect(html).toBe("<p>click</p>");
  });

  it("renders datetime nodes with a machine-readable timestamp", () => {
    const { html } = proseMirrorToHtml({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "datetime",
              attrs: { date: "2026-12-11T19:00:00Z", timezone: "UTC" },
            },
          ],
        },
      ],
    });
    expect(html).toContain('<time datetime="2026-12-11T19:00:00.000Z">');
  });

  it("renders spoiler nodes as collapsible details", () => {
    const { html } = proseMirrorToHtml({
      type: "doc",
      content: [
        {
          type: "spoiler",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Hidden" }] }],
        },
      ],
    });
    expect(html).toBe(
      '<details class="spoiler"><summary>Spoiler</summary><div class="spoiler-content"><p>Hidden</p></div></details>',
    );
  });

  it("makes duplicate headings unique in the TOC", () => {
    const { toc } = proseMirrorToHtml({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Changes" }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Changes" }] },
      ],
    });
    expect(toc.map((item) => item.id)).toEqual(["changes", "changes-2"]);
  });

  it("promotes the updated patch notes heading to a top-level section", () => {
    const { toc } = proseMirrorToHtml({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Bug Fixes" }] },
        {
          type: "heading",
          attrs: { level: 3 },
          content: [{ type: "text", text: "Bug Fixes - Items" }],
        },
        {
          type: "heading",
          attrs: { level: 3 },
          content: [{ type: "text", text: "Updated Patch Notes:" }],
        },
      ],
    });
    expect(toc.map((item) => [item.text, item.level])).toEqual([
      ["Bug Fixes", 2],
      ["Bug Fixes - Items", 3],
      ["Updated Patch Notes:", 2],
    ]);
  });
});

describe("parsePoe2Post", () => {
  it("extracts title, HTML, TOC and forum from the community API response", () => {
    const result = parsePoe2Post({
      data: {
        id: 683,
        title: "Content Update 1.0.0 - Path of Exile 2: Full Release",
        tags: [{ id: "patch-notes", title: "Patch Notes" }],
        content: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { id: null, level: 2 },
              content: [{ type: "text", text: "The Complete Six-Act Campaign" }],
            },
            { type: "paragraph", content: [{ type: "text", text: "Body" }] },
          ],
        },
      },
      meta: {},
    });

    expect(result.title).toBe("Content Update 1.0.0 - Path of Exile 2: Full Release");
    expect(result.subforumId).toBe("poe2-patch-notes");
    expect(result.subforumName).toBe("Patch Notes");
    expect(result.toc).toEqual([
      { id: "thecompletesix-actcampaign", text: "The Complete Six-Act Campaign", level: 2 },
    ]);
    expect(result.html).toContain(">The Complete Six-Act Campaign</h2>");
    expect(result.html).toContain("<p>Body</p>");
  });
});

describe("parsePoe2ThreadList", () => {
  it("prefixes post ids and converts dates to ISO", () => {
    const threads = parsePoe2ThreadList({
      data: [
        {
          id: 683,
          title: "Content Update 1.0.0",
          createTime: "2026-12-08T01:14:23+00:00",
          author: { name: "Stacey_GGG#0000" },
        },
      ],
      meta: { pagination: { total: 1 } },
    });

    expect(threads).toEqual([
      {
        id: "poe2-683",
        title: "Content Update 1.0.0",
        createdAt: "2026-12-08T01:14:23.000Z",
        author: "Stacey_GGG#0000",
      },
    ]);
  });
});
