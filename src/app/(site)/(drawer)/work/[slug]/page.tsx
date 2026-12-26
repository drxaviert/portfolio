import { notFound } from "next/navigation";
import type { Metadata, ResolvingMetadata } from "next";
import type { ReactNode } from "react";
import { CANVAS_MEDIA } from "@/components/canvas/items";
import type { CanvasItem } from "@/components/canvas/infinite-canvas";
import { CanvasReader } from "@/components/work/canvas-reader";
import { mdxComponents } from "@/components/work/mdx-components";
import { Reader } from "@/components/work/reader";
import { getMedia } from "@/lib/media";
import { pageMetadata } from "@/lib/page-metadata";
import { getWork, listWork } from "@/lib/work";
import { WORK_BODIES } from "@/lib/work-bodies";
import { workMetadata } from "@/lib/work-metadata";

/**
 * Dev only: `/work/work-playground?pace` compares entrance and exit lengths, live
 * (pf-9cv.33). The NODE_ENV test folds to false in a production build, taking
 * the require with it.
 */
const PaceCompare: ((props: { children: ReactNode }) => ReactNode) | null =
  process.env.NODE_ENV === "development"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("@/components/dev/pace-compare").PaceCompare
    : null;

// The study needs the slug to exist at all, so there is no instant shell to
// stream in ahead of it.
export const instant = false;

export function generateStaticParams() {
  return listWork().map(({ slug }) => ({ slug }));
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { slug } = await params;

  // Unknown or hidden: the page 404s and claims no address.
  if (!getWork(slug)) return {};

  return pageMetadata(`/work/${slug}`, parent, workMetadata(slug));
}

/**
 * `/work/<slug>`: a study inside the drawer. The homepage and the panel belong
 * to the route's layout (`layout.tsx`), so this page is only the article — a
 * direct load and an in-app step both land in the same open drawer.
 */
export default async function WorkPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { slug } = await params;
  const meta = getWork(slug);

  if (!meta) notFound();

  if (meta.layout === "canvas") {
    const query = await searchParams;
    const items: CanvasItem[] = CANVAS_MEDIA.map((entry, index) => ({
      key: `${entry.id}--${index}`,
      project: entry.project,
      media: getMedia(entry.id),
    }));

    const reader = (
      <CanvasReader
        meta={meta}
        items={items}
        edgeBlur={query.edgeblur !== "off"}
      />
    );

    return PaceCompare ? <PaceCompare>{reader}</PaceCompare> : reader;
  }

  const { default: Body } = await WORK_BODIES[meta.slug]();

  return (
    <Reader meta={meta}>
      <Body components={mdxComponents} />
    </Reader>
  );
}
