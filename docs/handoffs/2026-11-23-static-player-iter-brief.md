# Task: Iterate static player V1 "Frosted" + V2 "After hours" (Paper)

You have the Paper MCP. Before any other Paper call, run get_guide({topic:"paper-mcp-instructions"}). Call get_font_family_info for "Work Sans" before you style any text.

Paper file "portfolio" (id 01M6WKV32PWB1CH8KKRGGD5YW2), page "Music card — vinyl storyboard" (pageId p-L-0). Source artboards: "Static player · V1 – Frosted" (HKY-0) and "Static player · V2 – After hours" (HKZ-0). Dat left the same comment on both: **"Like, try using real album and accent color of the phase of the day."**

## Changes
1. **Real album art.** Replace the generated pastel bloom and disc with real artwork as an <img>. Use the YouTube thumbnail of the track the prototype plays: https://i.ytimg.com/vi/5NV6Rdv1a3I/maxresdefault.jpg (fall back to hqdefault.jpg if that doesn't load). The track is Daft Punk "Get Lucky" from *Random Access Memories*, so set the title "Get Lucky", the artist "Daft Punk" and the time "1:24 / 4:09". Crop it with object-fit: cover. The art's radius follows the nesting rule: 8px when it sits inside the 12px card padding. You may keep the vinyl disc as a motif with the real art on its label or sleeve if that reads better. Use your judgment, but the real cover must be clearly recognizable.
2. **Phase accent colours.** Read the four theme phases in the repo file `C:/Users/Dat/orca/workspaces/portfolio/tope/src/app/globals.css`. The phase blocks are near lines 386, 477, 556 and 636 (Day, Dawn, Dusk, Night; confirm which is which from the selectors). From each block, take `--primary`, the ring-glow, the `--tracker-*` accents and the surface/on-surface values. Use the phase accent wherever V1/V2 used #3687D9 or a bloom tint: the progress fill, the play-button accent, and any glow behind the art.
3. **Deliverable.** Make a new artboard "Static player · Iteration – phases". Lay out a 2×4 grid. Rows are the V1 Frosted style and the V2 After-hours style. Columns are Day, Dawn, Dusk and Night. Each card uses that phase's surface and text tokens: V1 is the light-surface treatment and V2 is the dark one. At Night, V1 adapts to Night's surfaces, so note when the two styles converge. Each card is 275×276 with a 12px label above it ("V1 · Dawn"). Under each column, show a small swatch chip with the hex accent. Don't edit HKY-0, HKZ-0 or anything else.

## Hard rules
Card: 12px padding, 12px radius, inner radii 8 or 4, no border. Shadow: `0 0 0 1px rgba(0,0,0,.06), 0 1px 2px -1px rgba(0,0,0,.06), 0 2px 4px 0 rgba(0,0,0,.04)` for light; `0 0 0 1px rgba(255,255,255,.08)` for dark. Font: Work Sans at 12/14/16/20/24. All spacing on a 4px grid. Check accent-on-surface contrast for the progress fill and play icon. If a phase accent is too light on its surface, darken it for that use only and note it.

## Quality
Prefer duplicate_nodes + update_styles. Take one get_screenshot per row and fix any issues, at most 2 passes per row. Call finish_working_on_nodes when done.

## Report via worker_done (≤12 lines)
Whether the real art loaded, the 4 phase accent hexes used, any contrast adjustments, and anything you couldn't do. No node IDs, no screenshots.
