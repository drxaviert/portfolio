import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Work_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { NavDock } from "@/components/nav/nav-dock";
import { SkipLink } from "@/components/nav/skip-link";
import { PersistentPlayerProvider } from "@/components/player/persistent-player-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { homeFramesCss } from "@/lib/home-frames";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { ENTRANCE_CLOCK_SCRIPT } from "@/lib/entrance-clock-script";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

const workSans = Work_Sans({
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
  variable: "--font-work-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} - Homepage`,
    template: `${SITE_NAME} - %s`,
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  // The page paints under the notch and the home indicator; content pads back
  // out with --safe-* / --page-gutter (globals.css, pf-h2p.32.6). Zoom stays on.
  viewportFit: "cover",
  // No themeColor here: it follows the site's phase, not the OS scheme.
  // THEME_INIT_SCRIPT adds the one <meta name="theme-color"> before paint
  // (outside React, so hydration never duplicates it) and writeThemeColor
  // (theme.ts) keeps it on the phase.
};

/**
 * Script-running flag for the drawer entrance hold (work-list.css). The hold
 * keeps server markup at opacity 0 until hydration arms the entrance, so it
 * must only apply when script is running: it is gated on html[data-js]. If the
 * bundle fails or is late, data-js-late releases the hold after 3s so /about
 * and /work never stay invisible.
 */
const JS_FLAG_SCRIPT = `(function(){var r=document.documentElement;r.setAttribute("data-js","");window.setTimeout(function(){r.setAttribute("data-js-late","");},3000);})();`;

/**
 * Motion debugging (docs/motion-debugging.md): the time-warp boot script and
 * the overlay mount only in development. The NODE_ENV test folds away in a
 * production build, taking the require with it.
 */
const DEV = process.env.NODE_ENV === "development";
/* eslint-disable @typescript-eslint/no-require-imports */
const TIME_WARP_SCRIPT: string = DEV
  ? require("@/components/dev/motion-debug/time-warp").TIME_WARP_SCRIPT
  : "";
const FIT_MIN_SCRIPT: string = DEV
  ? require("@/components/dev/fit-min-script").FIT_MIN_SCRIPT
  : "";
const TIER_SCRIPT: string = DEV
  ? require("@/components/dev/tier-script").TIER_SCRIPT
  : "";
const SKY_ANCHOR_SCRIPT: string = DEV
  ? require("@/components/dev/sky-anchor-script").SKY_ANCHOR_SCRIPT
  : "";
const INDEX_ENTRANCE: { script: string; css: string } | null = DEV
  ? {
      script: require("@/components/dev/index-entrance").INDEX_ENTRANCE_SCRIPT,
      css: require("@/components/dev/index-entrance").INDEX_ENTRANCE_CSS,
    }
  : null;
const MotionDebugLoader: (() => ReactNode) | null = DEV
  ? require("@/components/dev/motion-debug/loader").MotionDebugLoader
  : null;
/* eslint-enable @typescript-eslint/no-require-imports */

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={workSans.variable} suppressHydrationWarning>
      <head>
        {/* The home frame set, generated from one table (src/lib/home-frames.ts). */}
        <style
          id="home-frames"
          dangerouslySetInnerHTML={{ __html: homeFramesCss({ dev: DEV }) }}
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: JS_FLAG_SCRIPT }} />
        {DEV && (
          <script dangerouslySetInnerHTML={{ __html: TIME_WARP_SCRIPT }} />
        )}
        {DEV && <script dangerouslySetInnerHTML={{ __html: FIT_MIN_SCRIPT }} />}
        {DEV && <script dangerouslySetInnerHTML={{ __html: TIER_SCRIPT }} />}
        {DEV && (
          <script dangerouslySetInnerHTML={{ __html: SKY_ANCHOR_SCRIPT }} />
        )}
        {INDEX_ENTRANCE && (
          <>
            <style dangerouslySetInnerHTML={{ __html: INDEX_ENTRANCE.css }} />
            <script
              dangerouslySetInnerHTML={{ __html: INDEX_ENTRANCE.script }}
            />
          </>
        )}
      </head>
      <body>
        <ThemeProvider>
          <PersistentPlayerProvider>
            <SkipLink />
            {children}
            {/* The home entrance's clock (lib/entrance-clock-script.ts). */}
            <script
              dangerouslySetInnerHTML={{ __html: ENTRANCE_CLOCK_SCRIPT }}
            />
            {/* One nav for the whole site, after the page so the overlay's focus
                trap can cycle from the panel into it. The homepage's edge blur is
                mounted by `/` itself (app/(site)/page.tsx), not here. */}
            <NavDock />
            {MotionDebugLoader && <MotionDebugLoader />}
          </PersistentPlayerProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
