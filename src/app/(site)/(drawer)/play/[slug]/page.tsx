import { notFound } from "next/navigation";
import type { Metadata, ResolvingMetadata } from "next";
import { PlayReader } from "@/components/play/play-reader";
import { mdxComponents } from "@/components/work/mdx-components";
import { getPlay, listPlay } from "@/lib/play";
import { pageMetadata } from "@/lib/page-metadata";
import { loadPlayBody } from "@/lib/work-bodies";

export const instant = false;

export function generateStaticParams() {
  return listPlay().map(({ slug }) => ({ slug }));
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { slug } = await params;
  const meta = getPlay(slug);

  // Unknown: the page 404s and claims no address.
  if (!meta) return {};

  return pageMetadata(`/play/${slug}`, parent, {
    title: meta.title,
    description: meta.summary,
  });
}

/** `/play/<slug>`: a Play study inside the drawer, like `/work/<slug>`. */
export default async function PlayStudyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = getPlay(slug);

  if (!meta) notFound();

  const { default: Body } = await loadPlayBody(meta.slug);

  return (
    <PlayReader meta={meta}>
      <Body components={mdxComponents} />
    </PlayReader>
  );
}
