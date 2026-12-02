# Task: "Pulled in" card treatment for the static player (Paper)

You have the Paper MCP. Run get_guide({topic:"paper-mcp-instructions"}) first, then get_font_family_info("Work Sans").

File "portfolio" (id 01M6WKV32PWB1CH8KKRGGD5YW2), page p-L-0 ("Music card — vinyl storyboard").
- Style reference: node **HTZ-0** (image "White webpage design"). Take ONE get_screenshot of it. Its cards look "pulled in" or cushioned. The card fill is the same grey as the page. A large, soft white INSET glow brightens all four edges evenly, with no light direction, no dark edge, no outer shadow and no stroke. Text sits flat on the grey centre.
- Source: the artboard "Static player · Iteration – phases" (2×4 grid: V1 Frosted / V2 After hours × Day / Dawn / Dusk / Night, using the real Get Lucky art). Don't modify it.

## Deliverable
Make a new artboard, "Static player · Pulled in", placed below the Iteration board and clear of everything else. Duplicate the V1 row (all 4 phases) twice:
- **Row 1 "Current":** an unchanged copy, as the baseline.
- **Row 2 "Pulled in":** the same cards with only the card surface changed:
  - Day/Dawn/Dusk: card background = page grey #e5e5e5 (the artboard background is also #e5e5e5). Remove the outer card shadow and use `box-shadow: inset 0 0 20px 4px rgba(255,255,255,.95), inset 0 0 6px 0 rgba(255,255,255,.7)`.
  - Night: artboard bg #0d0d0d, card bg #0d0d0d, `inset 0 0 20px 3px rgba(255,255,255,.08), inset 0 0 6px 0 rgba(255,255,255,.05)`. If the edge is barely visible, raise it to around .14/.08 and note what you used.
  - Inner elements (art, title well, play button) keep their current styles. If the #f2f2f2 title well disappears on the grey card, change it to a white well at 60–80% opacity and note it.
- **Row 3 "Pulled in · stronger":** the same as row 2 with a 28px blur / 6px spread rim, so Dat can compare intensities.

Card: 275×276, 12px padding, 12px radius, no border, Work Sans. Inner radii 8/4. 4px grid. Put a 12px label above each card ("Pulled in · Dusk") and a row title at the left.

To show each phase on a matching background, give each column a page-background strip behind its cards: #e5e5e5 for the light phases and #0d0d0d for Night, so the effect reads the way it would on the site.

## Quality
Prefer duplicate_nodes + update_styles. Take one get_screenshot of the finished artboard and fix any issues (at most 2 passes). Call finish_working_on_nodes.

## Report via worker_done (≤10 lines)
The final shadow values per phase, any well or Night adjustments, and whether the effect reads like HTZ-0. No node IDs or screenshots.
