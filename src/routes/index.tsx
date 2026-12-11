import { createFileRoute, Link } from "@tanstack/react-router";
import styles from "./index.module.css";
import { FeaturedLink } from "~/components/featured-thread-link";
import { LatestSection } from "~/features/feed/LatestSection";
import { getLatestThreads } from "~/server/functions";

export const Route = createFileRoute("/")({
  loader: async () => ({
    feedPromise: getLatestThreads(),
  }),
  component: Home,
  head: () => ({
    meta: [{ title: "PoE Patch Notes" }],
  }),
});

const FORUM_GROUPS = [
  {
    label: "PoE1",
    forums: [
      {
        name: "News",
        opts: [
          { id: "news", lang: "en" },
          { id: "news", lang: "ru" },
        ],
      },
      {
        name: "Patch Notes",
        opts: [
          { id: "patch-notes", lang: "en" },
          { id: "patch-notes", lang: "ru" },
        ],
      },
    ],
  },
  {
    label: "PoE2",
    forums: [
      {
        name: "News",
        opts: [
          { id: "poe2-announcement", lang: "en" },
          { id: "poe2-announcement", lang: "ru" },
        ],
      },
      {
        name: "Patch Notes",
        opts: [
          { id: "poe2-patch-notes", lang: "en" },
          { id: "poe2-patch-notes", lang: "ru" },
        ],
      },
    ],
  },
  {
    label: "PoE2 Early Access",
    forums: [
      {
        name: "News",
        opts: [
          { id: "2211", lang: "en" },
          { id: "2271", lang: "ru" },
        ],
      },
      {
        name: "Patch Notes",
        opts: [
          { id: "2212", lang: "en" },
          { id: "2272", lang: "ru" },
        ],
      },
    ],
  },
] as const;

const FEATURED_LINKS = [
  {
    id: "poe2-683",
    label: "1.0 Patch Notes — EN",
    title: "Content Update 1.0.0 - Path of Exile 2: Full Release",
  },
] as const;

function Home() {
  const { feedPromise } = Route.useLoaderData();

  return (
    <div className={`container ${styles.page}`}>
      <section>
        <h2 className="section-heading">Featured</h2>
        {FEATURED_LINKS.map(({ id, label, title }) => (
          <FeaturedLink key={id} id={id} label={label} title={title} />
        ))}
      </section>
      <LatestSection feedPromise={feedPromise} />
      <section>
        <h2 className="section-heading">Forums</h2>
        {FORUM_GROUPS.map((group) => (
          <div key={group.label} className={styles.forumGroup}>
            <h3 className={styles.groupHeading}>{group.label}</h3>
            <div className={styles.forumCards}>
              {group.forums.map((forum) => (
                <div key={forum.name} className={styles.formCard}>
                  <span className={styles.formName}>{forum.name}</span>
                  <div className={styles.formLangs}>
                    {forum.opts.map((opt) => (
                      <Link
                        key={opt.lang}
                        to="/forum/$forumId"
                        search={{ page: 1, lang: opt.lang }}
                        params={{ forumId: opt.id }}
                        className={styles.formLangLink}
                      >
                        <span className={styles.formLangText}>{opt.lang.toUpperCase()}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
