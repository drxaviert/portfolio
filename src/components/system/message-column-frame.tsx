"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { trimFitFlowHeight } from "@/lib/fit-scale";

/**
 * The scaled box of the message column. The CSS (message-screen.css) lays it out
 * and gives a first-paint flow height; a column taller than the viewport needs
 * the exact trim, which only the measured height can give, so the box keeps the
 * flow as tall as it is painted (fit-scale.md, `trimFitFlowHeight`).
 */
export function MessageColumnFrame({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const box = ref.current;

    return box ? trimFitFlowHeight(box) : undefined;
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
