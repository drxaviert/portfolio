import type { Metadata } from "next";
import { Suspense } from "react";
import { ReadMore } from "@/components/about/read-more";
import { ABOUT_SKETCH } from "@/components/sketch/about-sketch";
import { P5Sketch } from "@/components/sketch/p5-sketch";
import { AboutReader } from "@/components/about/about-reader";
import { Figure } from "@/components/work/media-parts";

export const metadata: Metadata = {
  title: "About",
  description: "Dat is a Toronto-based designer, motion artist and coder.",
};

const ABOUT_META = {
  title: "Hi, I’m Dat. I’m a Toronto-based designer, motion artist, and coder.",
  role: "Designer, motion artist, coder",
  subtitle: "Based in Toronto",
};

/** TEMP (pf-3x9.26): `?v=1|2|3` compares centring options; default 1. */
export default function AboutPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <AboutVariant searchParams={searchParams} />
    </Suspense>
  );
}

async function AboutVariant({
  searchParams,
}: {
  searchParams: Promise<{ v?: string }>;
}) {
  const { v } = await searchParams;
  const variant = v === "2" ? 2 : v === "3" ? 3 : 1;
  const top = variant !== 1;
  const sketch = (
    <div className="wd-fig wd-fig-wide">
      <P5Sketch
        source={ABOUT_SKETCH}
        caption="A live p5.js sketch and the code running it. Move the pointer over the dots."
      />
    </div>
  );

  return (
    <AboutReader
      meta={top ? { ...ABOUT_META, year: "—" } : ABOUT_META}
      variant={variant}
    >
      <p className="wd-p">
        For the past six-plus years, I’ve bounced between 3D, motion graphics,
        and code. I build visuals for product launches, brand campaigns, and big
        screens, usually by wiring up procedural systems so I don’t have to do
        the tedious stuff by hand. Currently designing and animating at Docebo.
        Previously, I freelanced and worked at Good Form Studio, Bruce Mau
        Design, and HUMANCONTACT.
      </p>
      {top ? sketch : null}
      <p className="wd-p">
        Lately, I’ve been leaning back into design engineering and web work. Off
        the clock, I’m probably creating interactive experiences, breaking
        hardware, or queuing up ambient records.
      </p>
      <p className="wd-p">
        Always down to collaborate on thoughtful work. Say chao at{" "}
        <a href="mailto:chao@dattran.design" className="wd-link">
          chao@dattran.design
        </a>
        .
      </p>

      <ReadMore label="Read the long version">
        <p className="wd-p">
          I’ve been lucky to wear a lot of different hats and pick up bits and
          pieces along the way that shaped how I work today. At the core, I care
          deeply about design and technology, and I’ve been mixing design and
          code in both client work and my own side projects long before AI was
          even a thing.
        </p>
        <p className="wd-p">
          Even early on, I didn’t really want to just push pixels all day. I’d
          rather build a small system that could spit out variations for me.
        </p>
        {top ? null : sketch}
        <p className="wd-p">
          That mindset really paid off when I moved into complex 3D motion work.
          Underneath a lot of heavy visuals is just a solid system. Setting
          things up that way meant I could iterate way faster and spin up
          variations without starting from scratch every time.
        </p>
        <Figure
          wide
          caption="Stills coming soon: the 3D visuals and the system variations behind them."
        />
        <p className="wd-p">
          Even so, spending years in motion design got me thinking about how
          short-lived the work actually is. A whole team spends weeks or months
          on a one-minute video, people watch ten seconds of it, and then
          they’re already scrolling to the next thing.
        </p>
        <p className="wd-p">
          That’s a big reason I’m drawn back to interactive web work and design
          engineering. Stuff you build for the web actually sticks around.
          People can poke at it, play with it, and experience it over time
          instead of just watching it fly by. At the end of the day, I just like
          making things that bring a little delight to whoever stumbles onto
          them.
        </p>
      </ReadMore>
    </AboutReader>
  );
}
