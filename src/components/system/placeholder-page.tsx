import type { ReactNode } from "react";
import { HorizonLive } from "@/components/horizon/horizon-live";
import { MessageColumn } from "@/components/system/message-screen";

/**
 * A section that has a route but no content yet. It is the message column on
 * the home horizon, like the boundary screens, but it keeps the nav: these are
 * real destinations, so the dock stays to get back out.
 */
export function PlaceholderPage({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="relative flex min-h-svh flex-col overflow-hidden bg-surface pb-24 text-on-surface">
      <HorizonLive />

      <MessageColumn kicker={kicker} title={title}>
        {children}
      </MessageColumn>
    </main>
  );
}
