import { act, render, screen, waitFor } from "@testing-library/react";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme/theme-provider";
import AboutPage from "./about/page";
import DesignSystemPage from "./design-system/page";
import DrawerLayout from "./layout";
import PlayPage from "./play/page";
import PlayStudyPage from "./play/[slug]/page";
import WorkIndexPage from "./work/page";
import { listWork } from "@/lib/work";
import WorkPage from "./work/[slug]/page";

const mocks = vi.hoisted(() => ({ pathname: "/about" }));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => mocks.pathname,
  useRouter: () => ({
    back: vi.fn(),
    replace: vi.fn(),
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// next/font is a build-time transform.
vi.mock("next/font/google", () => ({
  Permanent_Marker: () => ({ className: "", style: { fontFamily: "marker" } }),
}));

// Vitest has no MDX transform; every body is a placeholder here.
vi.mock("@/lib/work-bodies", () => {
  const body = async () => ({ default: () => <p>Body</p> });
  return { loadWorkBody: body, loadPlayBody: body };
});

/** Any study in the reader layout. */
const STUDY = listWork().find((work) => work.layout === "reader")!;
const STUDY_PATH = `/work/${STUDY.slug}`;

const params = (slug: string) => ({
  params: Promise.resolve({ slug }),
  searchParams: Promise.resolve({}),
});

/** Every page file under the drawer's layout, with a URL that opens it. */
const PAGES: Record<
  string,
  { path: string; page: () => ReactNode | Promise<ReactNode> }[]
> = {
  about: [{ path: "/about", page: () => <AboutPage /> }],
  "design-system": [
    { path: "/design-system", page: () => <DesignSystemPage /> },
  ],
  play: [{ path: "/play", page: () => <PlayPage /> }],
  "play/[slug]": [
    { path: "/play/daily-art", page: () => PlayStudyPage(params("daily-art")) },
  ],
  work: [{ path: "/work", page: () => <WorkIndexPage /> }],
  "work/[slug]": [
    { path: STUDY_PATH, page: () => WorkPage(params(STUDY.slug)) },
    // The other study layout: the full-panel canvas.
    {
      path: "/work/work-playground",
      page: () => WorkPage(params("work-playground")),
    },
  ],
};

const entries = Object.values(PAGES).flat();
const drawer = (content: ReactNode) => (
  <ThemeProvider>
    <DrawerLayout>{content}</DrawerLayout>
  </ThemeProvider>
);

/** The page on screen names the dialog with its h1, and the h1 has focus. */
async function expectNamedAndFocused(): Promise<string> {
  let name = "";

  await waitFor(() => {
    const title = document.querySelector<HTMLElement>(
      ".wd-drawer-view:not([inert]) h1",
    )!;

    name = title.textContent!.trim();
    expect(name).not.toBe("");
    expect(screen.getByRole("dialog")).toHaveAccessibleName(name);
    expect(title).toHaveFocus();
  });

  return name;
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the drawer dialog's name and first focus", () => {
  it("covers every page under the drawer's layout", () => {
    const root = join(process.cwd(), "src", "app", "(site)", "(drawer)");
    const files = readdirSync(root, { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file.endsWith("/page.tsx"))
      .map((file) => file.slice(0, -"/page.tsx".length));

    // A new page belongs in PAGES above, so it is held to the same rule.
    expect(Object.keys(PAGES).sort()).toEqual(files.sort());
  });

  it.each(entries)("comes from the page's h1 on $path", async (entry) => {
    mocks.pathname = entry.path;
    window.history.replaceState({}, "", entry.path);
    const content = await entry.page();

    render(drawer(content));

    await expectNamedAndFocused();
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("follows the page through swaps inside the open drawer", async () => {
    const steps = ["/about", "/play", "/about", "/work", STUDY_PATH, "/about"];
    const names: string[] = [];
    let view: ReturnType<typeof render> | null = null;

    for (const path of steps) {
      const content = await entries
        .find((entry) => entry.path === path)!
        .page();

      mocks.pathname = path;
      window.history.replaceState({}, "", path);
      act(() => {
        if (view) view.rerender(drawer(content));
        else view = render(drawer(content));
      });
      names.push(await expectNamedAndFocused());
    }

    expect(names[0]).toMatch(/^Hi, I’m Dat/);
    expect(names).toEqual([
      names[0],
      "Play",
      names[0],
      "Work",
      STUDY.title,
      names[0],
    ]);
  });
});
