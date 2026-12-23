import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import RootLayout from "./layout";

vi.mock("next/font/google", () => ({ Work_Sans: () => ({ variable: "" }) }));

/** Component names and inline script bodies in the root layout's own tree. */
function collect(node: ReactNode, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const child of node) collect(child, out);
  } else if (isValidElement(node)) {
    const props = node.props as {
      children?: ReactNode;
      dangerouslySetInnerHTML?: { __html: string };
    };
    if (typeof node.type === "function") out.push(node.type.name);
    if (props.dangerouslySetInnerHTML) {
      out.push(props.dangerouslySetInnerHTML.__html);
    }
    collect(props.children, out);
  }

  return out;
}

describe("root layout", () => {
  it("gives phones the real page: no gate component or gate script", () => {
    const parts = collect(RootLayout({ children: "page" }));

    expect(parts).toContain("NavDock");
    expect(parts.join("\n")).not.toMatch(/mobile-?gate|data-gate-off/i);
  });
});
