import type { MDXProps } from "mdx/types";
import type { ComponentType } from "react";

export type StudyBody = { default: ComponentType<MDXProps> };

/**
 * The compiled body of a study, by slug: every MDX file in the folder, so a new
 * one needs no entry here. Server-only: the MDX files never enter a client
 * bundle, and each is loaded only for its own page.
 */
export const loadWorkBody = (slug: string): Promise<StudyBody> =>
  import(`../../content/work/${slug}.mdx`);

export const loadPlayBody = (slug: string): Promise<StudyBody> =>
  import(`../../content/play/${slug}.mdx`);
