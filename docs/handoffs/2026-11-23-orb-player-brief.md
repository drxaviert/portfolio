# Task: Concepts for merging the play/pause control into the nav's head orb (Paper)

You have the Paper MCP. Before anything else, run get_guide({topic:"paper-mcp-instructions"}). Run get_font_family_info("Work Sans") before you style any text.

## Context
Dat's portfolio nav has a "head" orb: a gradient circle on the left of the nav, acting as the avatar. A persistent music player keeps playing when a visitor leaves the home page. Today, off-home, a separate 28px orb-gradient play/pause button plus a 3-bar equalizer sits in the nav. Dat likes having the control in the nav but dislikes that it's a separate element. He wants the control **integrated with the head orb itself**.

Read the real sources first, as text only:
- Orb: `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl/src/components/home/home-nav.tsx` (OrbHead, ~lines 31-41). Gradient: `--orb-gradient` in `src/app/globals.css` (~line 162). Per-phase stops: Day #60A8E2→#0071C1; Dawn #FF90B9→#CB83FF; Dusk #B4D8FF→#F7C1D9 50%→#FFB451; Night #D6B49D→#FD6850 45%. Record the orb's real size and its nav placement.
- Current nav control: in the same worktree, look for the `offhome` nav variant from commit b41e6df.
- Existing Paper pages "Orb — four phases" (p-F-0) and "Orb — nine states" (p-G-0) in file "portfolio" (01M6WKV32PWB1CH8KKRGGD5YW2). Reuse the orb visuals: duplicate the nodes instead of redrawing them. Read them with get_tree_summary or get_jsx, and take at most 1 screenshot.

## Deliverable
Make a NEW page "Orb player — concepts" in the same file and pass its pageId explicitly. Don't touch other pages. Create **6 concepts**, one artboard each, named "0N – <name>". Each artboard is 1200×360 with background #e5e5e5.

Each artboard shows a strip of the real nav at actual size. Use the nav measurements from code: about 1136 wide, 64 tall. Show it in these states:
1. Idle, nothing played: the nav must look exactly like today.
2. Playing, off-home.
3. Hover or focus on the orb while playing.
4. Paused.

Label each state above it in 12px #4c4c4c, and add 2 lines of caption below in 12px. Then make one extra row per concept that shows the Night phase "Playing" state on a #0d0d0d strip.

Concepts to explore, each a distinct idea:
1. **Orb becomes the button.** On hover, the orb's face crossfades to a white play/pause glyph. While playing, the orb breathes slowly (scale 1→1.04) as the "playing" signal.
2. **Progress ring.** A 2px orb-gradient ring around the orb tracks playback progress. Click the orb to pause; the paused state shows the glyph.
3. **Equalizer inside the orb.** Three small white bars live inside the orb while playing and freeze when paused. Hover swaps them for the pause glyph.
4. **Orb + attached pill.** While playing, a capsule extends right from behind the orb: equalizer, then truncated "Get Lucky – Daft Punk", then a pause glyph. It collapses into the orb when idle. Show the collapsed and extended states.
5. **Satellite.** A tiny 12–14px orb-gradient dot orbits on the orb's edge, at about 4 o'clock, while playing. Hover expands the satellite into a 24px play/pause button that's visually attached to the orb.
6. **Your own idea.** One concept you think integrates better, such as the orb's gradient shifting with music, or a vinyl groove texture on the orb. Name it after what it does.

## Constraints
- The idle nav stays pixel-identical. Nothing may shift when playing starts: no layout reflow, and growth happens only via overlay or transform.
- The glyph is white with no glow (Dat's choice). Use the orb gradient only; don't add new accent colours.
- Spacing is on the 4px grid. Allowed radii are 2/4/8/12 or full circles. Use Work Sans at 12/14 only. Text colours are #0d0d0d / #4c4c4c (light) and #f2f2f2 / #b2b2b2 (Night).
- The hit target must be ≥24px, and the orb's role as the avatar/home link must stay clear. In the caption, note how clicking the orb is split between "home" and "play/pause", e.g. the orb plays/pauses only while music is active.

## Quality
Use one visual group per write_html call; prefer duplicating nodes. Take one get_screenshot per artboard and fix any clipping, at most 2 passes. Call finish_working_on_nodes.

## Report via worker_done (≤12 lines)
The orb size and placement as read from code, the 6 concept names with one line each, and how each resolves the click conflict. No node IDs, no screenshots.
