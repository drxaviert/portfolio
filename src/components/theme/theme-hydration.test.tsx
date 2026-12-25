import { act, Suspense, use } from "react";
import type { ComponentType, ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { ThemeProvider, useTheme } from "./theme-provider";

afterEach(() => {
  document.body.innerHTML = "";
  delete document.documentElement.dataset.mode;
  delete document.documentElement.dataset.phase;
});

/**
 * pf-3x9.154: a route whose chunk is still loading is server markup React has
 * not hydrated yet. A context change above it (the theme going from the server's
 * placeholder to the real one) made React throw that markup away and render it
 * again, which replayed the drawer's entrance.
 */
async function hydrateLate(Provider: ComponentType<{ children: ReactNode }>) {
  let arrive = () => {};
  const chunk = new Promise<void>((resolve) => (arrive = resolve));
  let onServer = true;
  function Page() {
    if (!onServer) use(chunk);

    return <main>{useTheme().phase}</main>;
  }
  const app = (
    <Provider>
      <Suspense>
        <Page />
      </Suspense>
    </Provider>
  );
  const host = document.body.appendChild(document.createElement("div"));
  host.innerHTML = renderToString(app);
  onServer = false;
  const served = host.querySelector("main")!;
  expect(served).toHaveTextContent("day");

  document.documentElement.dataset.mode = "night";
  document.documentElement.dataset.phase = "night";
  const root = await act(async () => hydrateRoot(host, app));
  const whileLoading = host.querySelector("main");
  await act(async () => arrive());
  const after = host.querySelector("main");
  const text = after?.textContent;
  await act(async () => root.unmount());

  return { served, whileLoading, after, text };
}

it("keeps server markup that is still loading when the real theme arrives", async () => {
  const { served, whileLoading, after, text } =
    await hydrateLate(ThemeProvider);

  expect(whileLoading).toBe(served);
  expect(after).toBe(served);
  expect(text).toBe("night");
});
