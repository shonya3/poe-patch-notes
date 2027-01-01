import type { TocItem } from "~/server/parser";
import { DesktopToc } from "./DesktopToc";
import { MobileToc } from "./MobileToc";
import { useActiveHeading } from "./useActiveHeading";

export function Toc({ items, showComments = false }: { items: TocItem[]; showComments?: boolean }) {
  const activeId = useActiveHeading(items);

  return (
    <>
      <DesktopToc items={items} activeId={activeId} showComments={showComments} />
      <MobileToc items={items} activeId={activeId} showComments={showComments} />
    </>
  );
}
