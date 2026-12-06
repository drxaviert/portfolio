/**
 * A full-grid hairline above a Play study's copy. It is its own element (not a
 * pseudo on the half-width paragraph) so the reader's rule spotlight can light
 * it across columns 1-12 like an h2 row's rule (`.wd-copy-rule`, reader.css).
 */
export function CopyRule() {
  return <div className="wd-copy-rule" aria-hidden="true" />;
}
