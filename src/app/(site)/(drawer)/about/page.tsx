import type { Metadata, ResolvingMetadata } from "next";
import type { CSSProperties } from "react";
import { EvenRag } from "@/components/about/even-rag/even-rag";
import { ReadMore } from "@/components/about/read-more";
import { AboutReader } from "@/components/about/about-reader";
import { LinkRoom } from "@/components/about/link-swell/link-room";
import { FamilyPhotoAnnotations } from "@/components/about/family-photo-annotations";
import { Media } from "@/components/media/media";
import { PARALLAX_FRAME, PARALLAX_LAYER } from "@/components/media/parallax";
import { Figure } from "@/components/work/media-parts";
import { getMedia } from "@/lib/media";
import { pageMetadata } from "@/lib/page-metadata";

export function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  return pageMetadata("/about", parent, {
    title: "About",
    description: "Dat is a Toronto-based designer, animator and coder.",
  });
}

const EMAIL = "chao@dattran.design";
const ABOUT_PHOTO = "beautyplus-20260923102451269-save-a01b9d7d40";

/** The photo's own shape and focal point, which its frame crops by. */
function photoVars(): CSSProperties {
  const { width, height, focal } = getMedia(ABOUT_PHOTO);

  return {
    "--about-photo-ratio": `${width} / ${height}`,
    "--about-photo-y": `${focal?.y ?? 50}%`,
  } as CSSProperties;
}

/* The word joiner after the hyphen keeps "Toronto-based" on one line. Not a
   non-breaking hyphen: Work Sans has no glyph for it, so a fallback font would
   draw it. A word wider than the column can still break. */
const ABOUT_TITLE =
  "Hi, I’m Dat. I’m a Toronto-\u2060based designer, animator, and coder.";

/** Employer link: shares .wd-link, opens in a new tab. */
function CompanyLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className="wd-link"
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  );
}

export default function AboutPage() {
  return (
    <AboutReader
      title={ABOUT_TITLE}
      photo={
        <Figure className="about-photo-fig">
          {/* The photo and the annotations drawn over it are one parallax
              layer, so the marks and their targets stay on the faces. */}
          <div
            className={`about-photo-crop ${PARALLAX_FRAME}`}
            style={photoVars()}
          >
            <div className={`about-photo-layer ${PARALLAX_LAYER}`}>
              <FamilyPhotoAnnotations>
                <Media
                  id={ABOUT_PHOTO}
                  className="wd-media"
                  priority
                  sizes="(min-width: 768px) 50vw, 100vw"
                />
              </FamilyPhotoAnnotations>
            </div>
          </div>
        </Figure>
      }
    >
      <>
        <EvenRag className="wd-p">
          For the past six-plus years, I’ve worked across 3D, motion design, and
          code. I build visuals for product launches, brand campaigns, and big
          screens, usually by wiring up procedural systems so I don’t have to do
          the tedious stuff by hand. Currently designing and animating at{" "}
          <CompanyLink href="https://www.docebo.com">Docebo</CompanyLink>.
          Previously, I freelanced and worked at{" "}
          <CompanyLink href="https://goodform.studio">
            Good Form Studio
          </CompanyLink>
          ,{" "}
          <CompanyLink href="https://brucemaudesign.com">
            Bruce Mau Design
          </CompanyLink>
          , and{" "}
          <CompanyLink href="https://humancontact.com">
            HUMANCONTACT
          </CompanyLink>
          .
        </EvenRag>
        <EvenRag className="wd-p">
          Lately, I’ve been leaning back into creative coding and web work. Off
          the clock, I’m probably creating interactive experiences, breaking
          hardware, or queuing up another ambient song.
        </EvenRag>
        <EvenRag className="wd-p">
          Always down to collaborate. Say ‘chao’ at{" "}
          <LinkRoom text={EMAIL}>
            <a href={`mailto:${EMAIL}`} className="wd-link">
              {EMAIL}
            </a>
            .
          </LinkRoom>
        </EvenRag>
      </>

      <>
        <ReadMore label="If you’re interested">
          <EvenRag className="wd-p">
            I’ve been lucky to wear a lot of different hats and pick up bits and
            pieces along the way that shaped how I work today. At the core, I
            care deeply about design and technology, and I’ve been mixing design
            and code in both client work and my own side projects long before AI
            was even a thing.
          </EvenRag>
          <EvenRag className="wd-p">
            Even early on, I didn’t really want to just push pixels all day. I’d
            rather build a small system that could spit out variations for me.
          </EvenRag>
          <EvenRag className="wd-p">
            That mindset really paid off when I moved into complex 3D motion
            work. Underneath a lot of heavy visuals is just a solid system.
            Setting things up that way meant I could iterate way faster and spin
            up variations without starting from scratch every time.
          </EvenRag>
          <EvenRag className="wd-p">
            Even so, spending years in motion design got me thinking about how
            short-lived the work actually is. Many talented people spend weeks
            or months on a one-minute video, viewers watch ten seconds of it,
            and then they’re already scrolling to the next thing.
          </EvenRag>
          <EvenRag className="wd-p">
            That’s a big reason I’m drawn back to interactive web work and
            creative coding. Stuff you build for the web actually sticks around.
            People can poke at it, play with it, and experience it over time
            instead of just watching it fly by. At the end of the day, I just
            like making things that bring a little delight to whoever stumbles
            onto them.
          </EvenRag>
        </ReadMore>
      </>
    </AboutReader>
  );
}
