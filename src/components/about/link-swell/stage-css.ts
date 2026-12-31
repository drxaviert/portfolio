/**
 * The stand-in lines' own stylesheet. They live in a shadow root because every
 * frame restyles some forty of them, and out in the page each one is matched
 * against the whole site's CSS: about 3.5 times the style cost, which at a 4x CPU
 * slowdown was most of the frame. Their colours come through the root from the
 * host's variables (link-swell.css).
 */
const STAGE_CSS = `
.item {
  position: absolute;
  color: var(--link-swell-text);
  white-space: pre;
}

.link {
  color: var(--link-swell-text);
  transition: color var(--link-swell-transition);
}

.link[data-hover] {
  color: var(--link-swell-ink);
}

.link > .item {
  color: inherit;
}

/* The link's own words again, transparent, so the browser draws the same
   underline at the same height; stretching it leaves its thickness alone. */
.link > .underline {
  color: transparent;
  text-decoration: underline var(--link-swell-line) from-font;
  text-underline-offset: 2px;
  text-decoration-skip-ink: none;
  transform-origin: 0 50%;
  transition: text-decoration-color var(--link-swell-transition);
}

.link[data-hover] > .underline {
  text-decoration-color: var(--link-swell-ink);
}
`;

/** The layer's shadow root, with the stylesheet; made once per layer. */
export function stageRoot(layer: HTMLElement): ShadowRoot {
  if (layer.shadowRoot) return layer.shadowRoot;
  const root = layer.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STAGE_CSS);
  root.adoptedStyleSheets = [sheet];
  return root;
}
