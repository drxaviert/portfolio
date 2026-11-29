import type { MDXComponents } from "mdx/types";
import { HumanContactCredit } from "@/components/human-contact/human-contact-credit";
import { HumanContactEmbed } from "@/components/human-contact/human-contact-embed";
import { DailyPaintingEmbed } from "@/components/play/daily-painting-embed";
import { Media } from "@/components/media/media";
import { BriefQuote, DecisionTable, Note } from "./parts";
import { ContactSheet, Figure, Hero, Row, StepFigure } from "./media-parts";

/**
 * The Margin layout's MDX contract. Passed explicitly to the loaded body in
 * `app/(site)/(drawer)/work/[slug]/page.tsx`; the root `mdx-components.tsx` stays empty.
 */
export const mdxComponents: MDXComponents = {
  h2: ({ children }) => (
    <h2 className="wd-h2" dir="auto">
      {children}
    </h2>
  ),
  p: ({ children }) => (
    <p className="wd-p" dir="auto">
      {children}
    </p>
  ),
  a: ({ href, children }) => (
    <a className="wd-link" href={href}>
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="wd-ul" dir="auto">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="wd-ol" dir="auto">
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="wd-quote" dir="auto">
      {children}
    </blockquote>
  ),
  pre: ({ children }) => <pre className="wd-pre">{children}</pre>,
  code: ({ children }) => <code className="wd-code">{children}</code>,
  strong: ({ children }) => <strong className="wd-strong">{children}</strong>,
  em: ({ children }) => <em className="wd-em">{children}</em>,
  hr: () => <hr className="wd-hr" />,
  Note,
  Figure,
  Hero,
  Row,
  StepFigure,
  ContactSheet,
  Media,
  Brief: BriefQuote,
  Steps: DecisionTable,
  DailyPaintingEmbed,
  HumanContactEmbed,
  HumanContactCredit,
};
