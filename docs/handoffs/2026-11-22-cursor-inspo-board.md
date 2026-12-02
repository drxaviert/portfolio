# Handoff: cursor inspiration board (Paper)

## Goal
~30 cursor inspirations on the Paper "Cursors" page (file `portfolio`, id 01M6WKV32PWB1CH8KKRGGD5YW2, page p-C-0), themed for the calm pastel horizon-glow site.

## Decisions
- Research done by a Sonnet `research` agent (snippets only, not hands-on tested; 32 items, all URLs from real search results).
- Board = new artboard "Inspo — 32 cursors" (id FZB-0, 1440 wide, fit-content, bg #F6F5F8, world x 8396). Existing artboards (incl. old "Inspo" EDM-0) untouched.
- Previews are redrawn SVG sketches (no hotlinked images). Cards: 302px wide, white, radius 20, soft shadow (no border), 150px pastel preview tile, tag line "NN · Category", title, 1-line desc, host + "Fit: High/Med/Low" (colors #2E6B3A / #8A6A10 / #A33B3B). Font Work Sans.
- Grid frame FZG-0 (inside FZB-0) holds rows of 4 cards. Header FZC-0.

## State
Rows 1-5 (items 01-20) built: Row 1 FZI-0, Row 2 G0W-0, Row 3 G2A-0, Row 4 G3V-0, Row 5 G5B-0. Not screenshot-reviewed since row 1.

## To do
1. Row 1 cards are 290px wide (others 302): set the 4 cards (FZJ-0, FZV-0, G07-0, G0J-0) width 302px.
2. Build rows 6-8 (copy the Row 5 markup pattern via write_html into FZG-0, insert-children):
   - 21 Liveblocks Cursor (Med, liveblocks.io) · 22 Reactbits User Cursor (High, pro.reactbits.dev) · 23 X-Ray Figma Cursor (Low, 21st.dev, difference blend) · 24 react-realtime-cursor (Med, npm, cursor chat)
   - 25 21st.dev Cursor Glow (High, radial glow) · 26 Spotlight Hover Cursor (Med, Framer) · 27 Codrops Image Reveal Hover (High) · 28 Codrops Hover Preview + Mini Map (Med)
   - 29 Cursor Reveal Images (High, Framer) · 30 Magnifier cursor (Med, Framer) · 31 tholman cursor-effects (Low, emoji/trail) · 32 Pixel Mouse Trail (Med, Framer)
3. Fix header copy: it says "Ordered roughly by theme fit"; actual order is by category. Change to "Grouped by type".
4. Add a "Sources" block at the bottom listing all 32 URLs (Paper text has no links):
   1 motion.dev/magazine/introducing-magnetic-cursors-in-motion-cursor · 2 motion.dev/examples/react-ios-pointer · 3 developer.apple.com/videos/play/wwdc2020/10640 · 4 app.unpkg.com/morphing-pointer@0.5.4/files/readme.md · 5 ipados-cursor.vercel.app · 6 tympanus.net/codrops/2019/01/31/custom-cursor-effects/ · 7 tympanus.net/codrops/2020/03/24/animated-custom-cursor-effects · 8 tympanus.net/codrops/2021/05/26/how-to-code-a-crosshair-mouse-cursor-with-distortion-hover-effect/ · 9 tympanus.net/codrops/2022/08/24/custom-svg-cursors-with-an-interactive-emitter-effect/ · 10 tympanus.net/codrops/sketches/sketch-012-custom-cursor-two-circles-one-filled · 11 .../sketch-014-custom-cursor-filter-effect-and-delayed-motion · 12 tympanus.net/codrops/2023/06/07/gooey-cursor-effect/ · 13 lokeshdhakar.com/dev-203-gooey-mouse-cursor · 14 discourse.threejs.org/t/how-to-recreate-this-liquid-blob-masking-cursor-effect-from-landonorris-com/87857 · 15 21st.dev/@moumensoliman/components/liquid-cursor · 16 codepen.io/supah/pen/ZMoYbE · 17 github.com/Cuberto/mouse-follower · 18 framer.com/marketplace/components/velocity-cursor/ · 19 framer.com/marketplace/components/adaptive-cursor/ · 20 shadcn.io/components/cursor · 21 liveblocks.io/blog/new-react-components-for-adding-realtime-presence-and-contextual-commenting-to-your-app · 22 pro.reactbits.dev/docs/components/user-cursor · 23 21st.dev/@goodmotion/components/x-ray-figma-cursor · 24 npmjs.com/package/@7nohe/react-realtime-cursor · 25 21st.dev/@mohammadshehadeh/components/cursor-glow · 26 framer.com/marketplace/components/spotlighthovercursor/ · 27 tympanus.net/codrops/2018/11/27/image-reveal-hover-effects · 28 tympanus.net/codrops/?p=58785 · 29 framer.com/marketplace/components/cursor-reveal-images/ · 30 framer.com/marketplace/components/magnifier-cursor/ · 31 github.com/tholman/cursor-effects · 32 framer.com/marketplace/components/pixel-mouse-trail
5. Screenshot the full artboard (checkpoints: spacing/typography/contrast/alignment), then `finish_working_on_nodes` for FZB-0.

## Gotchas
- Paper tools need `fileId` passed explicitly (schemas demand it); pass pageId p-C-0 for page-scoped calls.
- Paper write_html returns every created node (big output); keep rows to one call each.
- Caveats to tell Dat: Rauno/Emil/Linear/Stripe cursors not found; several Framer items are paid; Motion+ Cursor is members-only.
