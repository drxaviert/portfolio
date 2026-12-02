# Task: Paper mocks of ambient gradient artwork to replace the album art

You have the Paper MCP. Before any other Paper call, run get_guide({topic:"paper-mcp-instructions"}). Run get_font_family_info("Work Sans") before you style any text.

## Context
Dat's portfolio home page has a now-playing music card (275×276) in the top-left. Today the top of the card shows the YouTube thumbnail as album art. The track is "Door to the Cosmos" by Chihei Hatakeyama, an ambient drone piece. Dat wants to replace the album art with something **ethereal, ambient, and gradient**: a generative visual that belongs to the site rather than a photo.

Card layout ("B / progress band"), inside 12px padding and a 12px card radius:
- Art area: full width (251px), radius 8, about 150px tall at 275.
- Below it, with 8px gaps: a timebar row (elapsed 12px · 2px progress bar with the orb-gradient fill · total).
- Last: a row with a surface-container title/artist well (radius 8) and a 48px round play button filled with the orb gradient, with a white glyph.
- Card fill: #fff in the light phases, #191919 at Night. Shadow `0 0 0 1px rgba(0,0,0,.06), 0 1px 2px -1px rgba(0,0,0,.06), 0 2px 4px 0 rgba(0,0,0,.04)` in light phases, `0 0 0 1px rgba(255,255,255,.08)` at Night. No border.

Site palette: each time-of-day phase has its own orb gradient, `--orb-gradient`, 45deg:
- Day #60A8E2→#0071C1
- Dawn #FF90B9→#CB83FF
- Dusk #B4D8FF→#F7C1D9 50%→#FFB451
- Night #D6B49D→#FD6850 at 45%
The site also has a subtle dithered WebGL "horizon glow" background that drifts and breathes slowly.

## Deliverable
Create a new page "Music card — ambient art" in file "portfolio" (01M6WKV32PWB1CH8KKRGGD5YW2). Pass its pageId explicitly, and don't touch other pages. Make **6 concepts**, one artboard each, named "0N – <name>". Each artboard holds the full card at 275×276 in all four phases side by side: Day, Dawn, Dusk, and Night, with Night on a #0d0d0d strip. Above each card put a 12px label; under the row put a 2-line caption covering what it is and how it would move or react in code. Rebuild the card faithfully. Only the art area changes.

Concepts to explore, each distinct and buildable in CSS or a small shader:
1. **Mesh aura:** soft, out-of-focus colour blobs (a mesh gradient) in the phase's orb colours, heavily blurred, slowly drifting.
2. **Horizon:** a low, glowing horizon line with sky-to-ground gradient bands, echoing the site's horizon-glow background. Grain or dither on top.
3. **Nebula / cosmos:** a deep-space gradient with faint stardust specks and a soft luminous core. It fits "Door to the Cosmos".
4. **Aurora ribbons:** two or three translucent curtain bands of light, gently waving.
5. **Breathing orb:** one large, soft, glowing sphere of the orb gradient floating in a hazy field. It breathes in scale and brightness while playing and is still when paused. This ties to the nav orb.
6. **Your own idea:** for example light through frosted glass, or a slow liquid gradient with refraction. Name it after the effect.

For each concept:
- Use only the phase's orb-gradient colours plus neutrals.
- Add subtle grain or noise, either a light SVG noise overlay or a dithered texture, so the gradients don't band.
- Keep the timebar and title well readable next to the art. The art sits on its own area and never runs behind text.
- Make the playing state visibly different from paused in the caption, and show it as a second small card where it matters.

## Quality
Prefer duplicate_nodes plus update_styles for the card frame. Use SVG and CSS gradients, blur, and SVG turbulence for grain. Take one get_screenshot per artboard and fix any clipping, with at most 2 passes. Call finish_working_on_nodes at the end.

## Report via worker_done (≤12 lines)
The page name, the 6 concept names with one line each, and the code technique each implies (CSS / SVG / WebGL). No node IDs, no screenshots.
