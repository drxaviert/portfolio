import { notFound } from "next/navigation";
import { NavHeadLaunch } from "./nav-head-launch";

/**
 * Throwaway prototype: slingshot-launch the nav head.
 *
 * Wraps the real HomeNav (the live nav is untouched). Pull the head back,
 * release, and it flies the other way and bounces around the viewport before
 * springing home. Dev-only; a production build 404s.
 */
export const metadata = {
  title: "Prototype · nav head launch",
  robots: { index: false, follow: false },
};

export default function NavHeadLaunchPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <NavHeadLaunch />;
}
