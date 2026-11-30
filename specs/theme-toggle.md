# Theme toggle

Route: every page with the nav dock (home, /work, /about). Component: `src/components/theme/theme-toggle.tsx`.

- Segmented control: Day, Night, Auto (md+ icon-only track). Day opens the phase row (Clock, Dawn, Midday, Dusk).
- Actions: click or arrow keys select a mode; hover shows a tooltip and the faint hover capsule.
- Hover motion (fine pointers, no reduced motion): Night's moon makes one full turn on a large orbit (radius 45), visible only in the top slice of the segment (clipped by an SVG clipPath), 800ms ease-in-out; Auto's minute hand turns 360deg and the hour hand 30deg. The clock and other icons use 600ms on the spring curve; other icons replay the entrance settle.
- States: selected fill follows the stretch-and-snap capsule; reduced motion fades only.
- Values: docs/design-system/motion.md, "Night and Auto hover".
