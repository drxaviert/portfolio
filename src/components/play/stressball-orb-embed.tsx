"use client";

import type { MouseEvent } from "react";
import { HomeNav } from "@/components/home/home-nav";
import { HeadSlingshot } from "@/components/nav/head-slingshot-host";
import "./stressball-orb-embed.css";

/**
 * The case-study embed: a real nav bar (HomeNav, the site dock's own bar and
 * orb head) inside the page, wrapped in its own slingshot host. It is the same
 * host and phase machine as the site nav's, one instance per slot, so the two
 * heads share every behaviour (tap vs drag, edge drag, expressions, spin,
 * empty-slot reset, music satellite) and collide through the orb world. Its
 * head flies the whole viewport and returns to THIS bar's slot.
 *
 * The links are not functional here: the bar is a specimen, so a click on a
 * link is swallowed. The theme toggle still works (it is the site's own).
 */
function inertLinks(event: MouseEvent<HTMLDivElement>) {
  if ((event.target as Element).closest("a")) {
    event.preventDefault();
    event.stopPropagation();
  }
}

export function StressballOrbEmbed() {
  return (
    <figure className="wd-fig wd-fig-wide dp-embed">
      <div className="sb-nav-stage">
        <HeadSlingshot className="sb-nav-host" onClickCapture={inertLinks}>
          <HomeNav label="Demo navigation" />
        </HeadSlingshot>
      </div>
    </figure>
  );
}
