# Cosmic sky (music mode)

Route: every page that mounts `SharedHorizon` (home is the main one); no route of its own.

What is on it

- A decorative top-half sky over the horizon: stars at night, a pale aurora by day and dawn, both at dusk.
- The aurora is two curtains. Each is one hanging sheet: some stretches fold back on themselves and glow, others hang smooth, about half and half, and they slowly trade places. The lower edge is crisp in folds and softer elsewhere; the top fades to clear.
- The aurora lights the sky around and below it: light made from the curtain's own pixels, so it moves and fades with it. The curtain's hue turns toward the sky beside it (left to right), at a richer chroma.
- Three fixed layers, `aria-hidden`, no pointer events: the aurora's light (648px), the main sky over it under the edge blur, and a z-41 star canvas for stars inside the blur band.

Actions

- Press play on "Door to the Cosmos": `<html data-listening="true">` fades the sky in (3.5s, `--ease-calm`); pause fades it out (1.2s).
- Switch the theme phase: the sky repaints in the new phase inside the theme crossfade.
- `?tune=1` opens the tuning section (dev builds only); `?listen=1` forces the listening state. Fade, folds, mix and blend are constants: `AURORA_FADE`, `AURORA_FOLDS`, `AURORA_BLEND` in `cosmic-sky.ts`.

States

- Idle / not listening, or tab hidden: no animation frames; it resumes where it stopped.
- Listening: stars twinkle and drift; bass sways the aurora (eased over 0.25s), mid brightens it. With no readable audio bands only the ambient motion shows (not checked on the live site).
- Aurora strength: dawn and midday scale the preset by 3x (`dawnAuroraGain`, `dayAuroraGain`).
- Dusk: rose left blob (`--horizon-1`, alpha 0.12), softened in music mode by `--horizon-1-listen-damp` (0.65).
- Reduced motion: a still frame with both folds and smooth stretches, after a 400ms crossfade; no reactivity.
- No 2D canvas: static CSS fallback, without folds, light or hue turn.
- Work drawer open: below 768 the loop holds the frame; from 768 it runs at 15fps behind the panel (`ambient-hold.ts`).
- Resize: repaints in the same frame; stars and folds keep their scene positions.

Spec: `docs/design-system/motion.md` (Cosmic sky; known gaps under "the aurora curtain" and "the aurora in the sky"). The now-playing card's art dissolve is there too.
