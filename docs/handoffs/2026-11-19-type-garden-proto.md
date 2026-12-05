# Handoff: Type Garden prototype + Sprawl mode (2026-11-19)

## Goal
Study prototype of https://type-garden.vercel.app/ (by Akshat Agarwal), then a new hold-to-grow "Sprawl" mode reusing its vines/flowers.

## Where
- Prototype folder, OUTSIDE this repo: `C:\Users\Dat\orca\type-garden-proto\`. This is a plain folder with no git and not deployed.
- `index.html` is the whole app (single file, Canvas 2D, ~1536 lines); `glyphs.json` holds the letter outlines; `check\` holds the Playwright scripts, `report.json` and screenshots.
- Serve with `npx serve -l tcp://0.0.0.0:5180 .` from that folder. Test at http://localhost:5180 and http://192.168.2.33:5180.
- Plan for Sprawl: `~/plans/using-these-flowers-and-dreamy-wirth.md` (Claude profile home).

## Decisions + why
- **Font:** Playfair Display Bold, not GT Ultra, because GT Ultra is commercial. `glyphs.json` was regenerated from Playfair with `tools/make-glyphs.mjs`.
- **Multiplayer:** off (`LIVE={url:'',key:''}`). Never use the author's Supabase key.
- **Sprawl choices (Dat's):** it is its own tab, growth follows the cursor while held, and it withers on release. Cap is about 600 elements per hold.

## State
- Type mode, Poster mode and Sprawl all pass the worker's checks: 0 console errors, 60 fps at the cap on GPU, exports include sprawl.
- Both features were built by DeepSeek worker dispatch `ctx_a139803549f3` (opencode).

## Open / next
- DONE: guide page `type-garden-proto\guide\index.html` (9 chapters, 12 live plates, 17/17 checks). It is published privately at https://claude.ai/artifact/4SZggfLDsxwMEXDgjyN9j6. To update it, republish the same file path.
- Possible tweak: drag-trail shoots look like separate sprigs. The idea is to attach trail spawns to the nearest existing tip so it reads as one creeping vine.
- Possible tweak: raise the default spawn rate (about 150 elements after 4 s now).
- Cleanup pending Dat's OK: stray untracked `src.txt` and `template.html` in the portfolio repo root. Move them to `type-garden-proto\_source\`; do not delete.
- Gotcha: the server dies when the session or worker closes, so restart it with the command above.
