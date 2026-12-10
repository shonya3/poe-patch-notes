import type { TocItem } from "~/server/parser";
import { DesktopToc } from "./DesktopToc";
import { MobileToc } from "./MobileToc";
import { useActiveHeading } from "./useActiveHeading";

export function Toc({ items }: { items: TocItem[] }) {
  const activeId = useActiveHeading(items);

  return (
    <>
      <DesktopToc items={items} activeId={activeId} />
      <MobileToc items={items} activeId={activeId} />
    </>
  );
}
