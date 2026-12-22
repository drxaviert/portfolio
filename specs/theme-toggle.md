# Theme toggle

Route: every page with the nav dock (home, /work, /about). Component: `src/components/theme/theme-toggle.tsx`.

- Segmented control: Day, Night, Auto (md+ icon-only track). Day opens the phase row (Clock, Dawn, Midday, Dusk).
- Actions: click or arrow keys select a mode; hover shows a tooltip and the faint hover capsule.
- Hover motion (fine pointers, no reduced motion): Night's moon runs only the visible slices of a large orbit (exits right, enters from the left, 600ms with the spring settle, clipped by an SVG clipPath); Auto's minute hand turns 360deg while the hour hand stays still (600ms, spring); both icon hovers play to completion if the pointer leaves. The clock and other icons use 600ms on the spring curve; other icons replay the entrance settle.
- States: selected fill follows the stretch-and-snap capsule; reduced motion fades only.
- Theme switch: the page crossfades, but the two tracks are lifted into their own view-transition groups (`theme-mode-track`, `theme-phase-row`) while `data-phase-switching` is set, so the capsule keeps stretching live instead of freezing under the old snapshot. Their surfaces (track and row fill, shadow, highlight fill) crossfade on the root's duration and easing too, so a live group blends with the page instead of snapping to the new palette. The flight clock starts on the first painted frame (`flight.start ??= now`); the hover capsule is in the same group and shares both.
- Browser chrome: `<meta name="theme-color">` follows the site phase (day surface in Dawn/Day/Dusk, night surface in Night), set before paint by the theme script and on every switch (`THEME_COLOR`, `src/lib/theme.ts`), not the OS scheme.
- Values: docs/design-system/motion.md, "Night and Auto hover" and "Selection highlight — stretch & snap".
- Phase row icon hover: skipped only while that icon's own entrance settle is still running (not for the whole 990ms entering window).
- Input stays live through the crossfade (pf-5lp.38): a press on the picker or any link mid-fade ends the fade and is answered; the last pick wins. Hover (capsule, icon settle, CSS tooltip) holds through a click's switch and clears afterwards only if the pointer really left. Returning to a tab after a boundary (focus, visibility, back/forward cache) applies at once; a boundary crossed while watching keeps the 4s fade. Another tab's pick follows via `storage`. Cold load places the capsule on the stored mode with no flight. Procedure: docs/design-system/motion.md, "Theme change — input stays live".
