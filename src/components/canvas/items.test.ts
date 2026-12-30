import { describe, expect, it } from "vitest";
import {
  CANVAS_MEDIA,
  CANVAS_MEDIA_IDS,
  FEATURED_PROJECTS,
  PROJECT_SLUGS,
  projectHref,
  projectLabel,
} from "./items";
import { listWork } from "@/lib/work";

function projectRuns() {
  const runs: { project: string; start: number; end: number }[] = [];

  for (const [index, item] of CANVAS_MEDIA.entries()) {
    const last = runs[runs.length - 1];
    if (last?.project === item.project) last.end = index;
    else runs.push({ project: item.project, start: index, end: index });
  }

  return runs;
}

describe("canvas media order", () => {
  it("lists every file once, under its project", () => {
    expect(new Set(CANVAS_MEDIA_IDS).size).toBe(CANVAS_MEDIA_IDS.length);
    for (const { id, project } of CANVAS_MEDIA)
      expect(project, id).not.toBe("");
  });

  it("opens with the featured projects, in order", () => {
    const first = projectRuns()
      .slice(0, FEATURED_PROJECTS.length)
      .map((run) => run.project);

    expect(first).toEqual([...FEATURED_PROJECTS]);
  });

  it("keeps every project in one contiguous run", () => {
    const projects = projectRuns().map((run) => run.project);

    expect(new Set(projects).size).toBe(projects.length);
  });

  it("does not butt the same project across the infinite repeat", () => {
    expect(CANVAS_MEDIA[0].project).not.toBe(
      CANVAS_MEDIA[CANVAS_MEDIA.length - 1].project,
    );
  });

  it("uses folder display names for the opened-view chip", () => {
    expect(projectLabel("Attitdue")).toBe("Attitude");
    expect(projectLabel("Shapes In Motion")).toBe("Shapes In Motion");
    expect(projectLabel("Cash App")).toBe("Cash App");
  });

  it("links every project with a case study to an existing page", () => {
    const pages = new Set(listWork().map((work) => `/work/${work.slug}`));

    for (const project of new Set(CANVAS_MEDIA.map((item) => item.project))) {
      const href = projectHref(project);

      expect(
        PROJECT_SLUGS,
        `"${project}" is on the canvas: give it its study's slug in PROJECT_SLUGS, or null`,
      ).toHaveProperty([project]);
      if (href === null) continue;
      expect(
        pages,
        `"${project}" on the canvas links to ${href}, which is not a study: set it to null in PROJECT_SLUGS`,
      ).toContain(href);
    }
  });
});
