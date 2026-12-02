import type { Metadata } from "next";
import "@/components/about/about.css";
import { ReadMore } from "@/components/about/read-more";
import { ABOUT_SKETCH } from "@/components/sketch/about-sketch";
import { P5Sketch } from "@/components/sketch/p5-sketch";
import { SectionPanel } from "@/components/work/section-panel";

export const metadata: Metadata = {
  title: "About",
  description: "Dat is a Toronto-based designer, motion artist and coder.",
};

export default function AboutPage() {
  return (
    <SectionPanel
      wide
      section="About"
      title="Hi, I’m Dat. I’m a Toronto-based designer, motion artist, and coder."
    >
      <div className="about-bio about-prose">
        <p>
          For the past six-plus years, I’ve bounced between 3D, motion graphics,
          and code. I build visuals for product launches, brand campaigns, and
          big screens, usually by wiring up procedural systems so I don’t have
          to do the tedious stuff by hand. Currently designing and animating at
          Docebo. Previously, I freelanced and worked at Good Form Studio, Bruce
          Mau Design, and HUMANCONTACT.
        </p>
        <p>
          Lately, I’ve been leaning back into design engineering and web work.
          Off the clock, I’m probably creating interactive experiences, breaking
          hardware, or queuing up ambient records.
        </p>
        <p>
          Always down to collaborate on thoughtful work. Say chao at{" "}
          <a
            href="mailto:chao@dattran.design"
            className="text-on-surface underline decoration-on-surface/40 underline-offset-4 hover:decoration-on-surface"
          >
            chao@dattran.design
          </a>
          .
        </p>
      </div>

      <ReadMore label="Read the long version">
        <div className="about-long">
          <p className="about-prose">
            I’ve been lucky to wear a lot of different hats and pick up bits and
            pieces along the way that shaped how I work today. At the core, I
            care deeply about design and technology, and I’ve been mixing design
            and code in both client work and my own side projects long before AI
            was even a thing.
          </p>
          <p className="about-prose">
            Even early on, I didn’t really want to just push pixels all day. I’d
            rather build a small system that could spit out variations for me.
          </p>
          <div className="about-figure">
            <P5Sketch
              source={ABOUT_SKETCH}
              caption="A live p5.js sketch and the code running it. Move the pointer over the dots."
            />
          </div>
          <p className="about-prose">
            That mindset really paid off when I moved into complex 3D motion
            work. Underneath a lot of heavy visuals is just a solid system.
            Setting things up that way meant I could iterate way faster and spin
            up variations without starting from scratch every time.
          </p>
          <figure className="about-figure">
            <div className="about-stills" aria-hidden="true">
              <div className="about-stills__tile" />
              <div className="about-stills__tile" />
              <div className="about-stills__tile" />
            </div>
            <figcaption className="about-stills__caption">
              Stills coming soon: the 3D visuals and the system variations
              behind them.
            </figcaption>
          </figure>
          <p className="about-prose">
            Even so, spending years in motion design got me thinking about how
            short-lived the work actually is. A whole team spends weeks or
            months on a one-minute video, people watch ten seconds of it, and
            then they’re already scrolling to the next thing.
          </p>
          <p className="about-prose">
            That’s a big reason I’m drawn back to interactive web work and
            design engineering. Stuff you build for the web actually sticks
            around. People can poke at it, play with it, and experience it over
            time instead of just watching it fly by. At the end of the day, I
            just like making things that bring a little delight to whoever
            stumbles onto them.
          </p>
        </div>
      </ReadMore>
    </SectionPanel>
  );
}
