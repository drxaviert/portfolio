import type { Metadata, ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";

/**
 * `/`: the homepage is the shared site layout's HomeScreen, and the viewport
 * edge blur that softens it is mounted there too (app/(site)/layout.tsx), so
 * the page itself adds nothing.
 */
export function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  return pageMetadata("/", parent);
}

export default function Home() {
  return null;
}
