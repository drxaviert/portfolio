# Media — as built (2026-11-19)

One manifest per file in `content/media/`. `<Media id="…" />` resolves it on the server, so a bad id
fails the build instead of drawing an empty frame. The ingest side is in
[real-work-intake.md](../workflows/real-work-intake.md#1-media); this page covers how the frame
behaves once it has an id.

## Browsing, uploading and publishing

`/dev/media` lists every manifest in `content/media` and nothing else, so the `<Media id="...">` you
copy is one that resolves. It runs under `pnpm dev` only and 404s in a production build. A card shows
the smallest image variant (or the video poster, never a playing video), the dimensions, duration,
recorded bytes and createdAt, with Copy tag and Copy id buttons and a filter/search over the list.

The page is also the ingest path: drop files anywhere, or press Upload files. Each drop is staged
with a caption, a with-audio toggle and HLS auto/force/off for video, then `POST /dev/media/api/upload`
streams the file into `media/inbox/` and a one-at-a-time queue runs `scripts/post.ts --only` on it.
Progress is polled from `/dev/media/api/jobs` (queued, encoding, uploading, done or the encoder's own
error), a done job refreshes the page, and a failure stays in the inbox for a retry.

The header counts manifests that are untracked or modified in git. Publish commits exactly those
paths and pushes `main`; it refuses unless the branch is `main` and every dirty path is under
`content/media/`, so work in progress never rides along. Byte counts are the ones the manifest
records, so an image card says "not recorded" instead of guessing.

## Slots

Every slot accepts a media id instead of its placeholder. A slot passed a `<Media>` child uses that
child instead, and a slot with neither keeps the neutral `div.wd-media` surface.

| Slot | How it takes media | Ratio | Source |
| --- | --- | --- | --- |
| `Figure` | `media="<id>"` or a `<Media>` child | the manifest's | `src/components/work/media-parts.tsx` `Figure` |
| `StepFigure` | `media="<id>"` or a `<Media>` child | `16 / 9` | `media-parts.tsx`, `reader.css` `.wd-step-media` |
| `ContactSheet` | `media="<id>"` or a `<Media>` child | the manifest's, on one frame | `media-parts.tsx`, `reader.css` `.wd-contact-single .wd-media` |
| `Cover` | the study's frontmatter, `cover: "media:<id>"` | the slot's box | `src/components/work/cover.tsx` `Cover` |
| bare `Media` | `id="<id>"` anywhere in MDX | the manifest's | `src/components/media/media.tsx` `Media` |

`Figure`'s `aspect` prop (default `16 / 9`) sizes only the placeholder that appears when there is no
media; with a manifest the frame takes the picture's own ratio (`media-parts.tsx` `Figure`).


A media cover resolves through `coverImageFor` to one picture: the widest AVIF and WebP variant at or
below 1280 (`src/lib/media.ts` `coverImageFor`), or a video's poster. The home carousel's cards draw it through
`src/components/home/home-screen.tsx` `coverFor` and `src/components/home/feature-cards/face.tsx` `Face`.
The work index's hover thumbnail passes the scene and the
resolved picture too (`src/components/work/work-list.tsx`), so a media cover shows there as well.

## Ratio and fit

`.media` sets its ratio inline from the manifest, `--media-aspect: width / height`, with a `16 / 9`
fallback (`src/components/media/media.css` `.media`). The picture fills the frame and crops
(`object-fit: cover`), so a slot whose box differs from the manifest crops rather than letterboxes.
The picture's own ratio is therefore the safe default for new slots.

### Focal point: which part a crop keeps (pf-h2p.38)

Below 768 the home card is portrait, so a 16:9 cover shows only 43% of its width. By default that is the
middle. A manifest can name another part:

```json
"focal": { "x": 30, "y": 50 }
```

**To set one:** open `content/media/<id>.json` (the id is the `thumb:` or `cover:` line in the study's
MDX), add the line, reload and look at the home
page at 390 wide. `x` and `y` are percentages from the left and the top, CSS `object-position`
semantics: 0 keeps the left (top) edge, 100 the right (bottom), 50 the middle. To centre a subject that
sits at `s`% of a 16:9 frame in the phone card, use `x = (s - 21.5) / 0.57`. Both axes are required,
0 to 100; anything else fails the build. `pnpm post --force` keeps it. It applies wherever that media
is cropped, desktop slots included; media shown whole ignores it.

**How it travels (one path):** `readFocal` (`src/lib/media.ts`) -> `focalStyle()` in
`src/lib/media-focal.ts` sets `--media-focal` on the frame -> the poster, clip, held canvas and blur
inside it read `object-position: var(--media-focal, center)`. The property is absent when no focal point is
set, so those crops are unchanged. The Work Playground's WebGL tiles crop in their shader, so they take the
same point as a uniform (`focalUv`). A new cropping surface: put `focalStyle(media.focal)` on the frame and
that one declaration on the media. Never write a literal `object-position` for one asset.

**Home covers, judged from the real files (2026-12-22):** set on Cash App (62), Infiniti (0), Shapes in
Motion (30) and Urban Decay (38). The other 14 were looked at and read best from the middle. Two wordmarks
are wider than the phone crop at any point, Infiniti (49% of the frame against 43%) and Linksys (54%);
those need a portrait poster, not a focal point.

### Parallax opt-out: pieces shown whole (pf-3x9.165)

A case study's figures drift inside their frames, which crops about 4.5% off each side (motion.md, "Media
parallax"). A piece with something to read in that strip says so in its manifest, and is drawn whole and
still:

```json
"parallax": false
```

`false` is the only value; `pnpm post --force` keeps it. The rule and
the list of pieces are in motion.md.

## Thumbnails (pf-h2p.38)

A phone's index row shows a small still (a study's footer has none: Dat, 2026-12-22), and a grid tile a larger one. Every
poster is 1920 wide and is frame 0, so it is both far too heavy for them and, for several pieces (Linksys, London Public
Library, Eroxon, Xylo, the flower), a blank or black frame. The still is its own file:

```
pnpm media:thumb <media-id> [original file] [--at <seconds>] [--tiles-only]
```

The original defaults to the one `pnpm post` archived on this machine, `media/archive/<id>.<ext>`.

It writes the whole frame to `public/thumbs/` at three widths and records them in the manifest: `<id>.webp` (384, `thumb`,
1 to 14 KB), `<id>-672.webp` (`thumb.large`, 3 to 29 KB) and `<id>-1344.webp` (`thumb.wide`, 7 to 72 KB: the largest
picture, 643px, at 2x). `--tiles-only` leaves the 384 file alone. They are part of the deploy, not the bucket, so they need
no upload and show the real picture under `MEDIA_ORIGIN=local`. It also records what a tile's clip needs:

| `thumb` field | What it is |
| --- | --- |
| `at` | the second the still was taken at; the clip starts there, so the picture comes alive in place |
| `loop` | `from`, `to`: where the clip has something to see, when it begins or ends on 0.2s or more of one flat tone. The still is back up over the rest (Linksys fades to black, the flower and London Public Library fade in) |
| `tileFocal` | by hand: how far across the picture a resting tile's window sits, 0 to 100, where the centre and `focal` are both wrong. Tiles only, so no other crop moves |

| Piece | Rule |
| --- | --- |
| Which still | `rowStill(work, phase)` in `src/lib/thumb-phase.ts`: the desktop hover's own piece (thumb clip, else thumb still, else cover) |
| Frame | `MediaThumb` (`src/components/media/media-thumb.tsx`): fixed 4:3 box, 72px wide, 8px radius, 1px inner hairline, cropped on the focal point |
| Grid tile | from 1024 a `<source>` offers `large` and `wide` at the width the tile draws (`tileSizes`, `tile-rows.ts`): 643px in a row of one or two, 424px in a row of three. The 384 file is the phone's |
| Loading | `loading="lazy"` and `display: none` from 768 in the list, so a desktop list never fetches one |
| Missing or failed | the plain surface; the box keeps its size. A manifest with no `thumb` falls back to its poster (heavy), and `row-still.test.ts` fails for a listed study. A tile's file that fails: the next smaller one |

Work Playground: the 384 stills are a centre crop of frame 0 of each phase loop (452x339 of 960x720 at x 249, y 192, so the
small pieces read at row size). The tile files are the whole frame, as its clip is, and stop at the loop's own 960px. To
remake the 384 one, crop the frame first. Daily Art has one 240px still, so its tile shows it whole on the plain surface
(`whole`, `lib/play.ts`) instead of enlarging it; a larger export can go in the same place.

A new study: run the command for its `thumb:` id (or its `cover:` id when it has none). Until then the server log names the
study and the command (`[work] …`) and the page draws the next smaller file, or the poster.

## Images

Images are a `<picture>`, not `next/image`: an AVIF `<source>`, then WebP, then an `<img>` whose
`srcSet` lists every width in the manifest (`src/components/media/media-image.tsx`). The
browser picks the width, so no request goes through Vercel's optimiser.

- The frame reserves the manifest ratio and the `img` carries `width`/`height`, so there is no
  layout shift.
- The 16px `lqip` is the frame's background image; it is already there before the file arrives, with
  no script to fade it (`media-image.tsx` `MediaImage`).
- `sizes` defaults to `(min-width: 768px) 560px, 100vw` (`media-image.tsx` `MediaImage`). The wide `Figure`
  passes `79vw` from 768 (the full 12-column span, `1136px` at the `1440` composition), so the
  browser picks a variant that matches the grid (`media-parts.tsx`).
- `priority` switches loading to `eager` and `fetchPriority` to `high`; everything else lazy-loads
  (`media-image.tsx` `MediaImage`).

## Video and autoplay policy

The clip is `muted`, `loop`, `playsInline`, `preload="none"`, with the poster set
(`src/components/media/media-video.tsx` `MediaVideo`).

| State | Behaviour |
| --- | --- |
| On screen | plays once 25% of the frame is visible (`media-video.tsx` `MediaVideo`) |
| Off screen | pauses; the observer's callback covers entry and exit |
| Hidden tab | pauses via `visibilitychange` (`media-video.tsx` `MediaVideo`) |
| Autoplay refused | the poster stays; the rejection is caught (`media-video.tsx` `MediaVideo`) |
| `prefers-reduced-motion: reduce` | never starts itself; the poster stays and a 44px button (or the controls bar, where `controls` is on) is the only way in (`media-video.tsx` `MediaVideo`) |

The reduced-motion button is 44px with the shared focus ring (`--focus-ring-w`, `--primary`) at `3px` offset
(`media.css` `.media-play`). Its label switches between `Play video` and `Pause video`
(`media-video.tsx` `MediaVideo`). The intent is that motion never starts on its own for a reader who asked
for less of it.

### Video controls bar (pf-2qb.9)

**Opt-in:** add `"controls": true` to the clip's manifest `content/media/<id>.json` (optional boolean, validated in `src/lib/media.ts`; the ingest never writes it). `MediaSlot` and the lightbox read it and pass `controls` to `MediaVideo`. Opted in today: `11242024-ordinary-growthfactors-16x9-a41566383b`, `niod-deciem-good-form-2d173cbf49`, `attitude-oceanly-2-66x-1920x1080-ahq-11-d208aa1314`, `metaview-keynote-video-f3caa0e422`, `pub-eroxon-15s-hero-e5274dfd9c`. **Starts muted (pf-3x9.105):** every video with controls, this bar or native, starts muted; the reader unmutes with the control. Opted-in clips with `hasAudio` share mute and volume through `audio-state.ts`, the one source of the default: an unmute carries to the lightbox copy and the other mounted clips, and the state returns to muted when the last of them unmounts (so leaving the study and coming back starts muted). A new controlled clip gets this from `MediaVideo`; do not set `muted` per call site. On `NotAllowedError` from `play()` the clip stays paused, the bar is forced visible (`data-needs-gesture`), and the next page gesture or play click starts it. Starting one inline clip pauses the others.

`src/components/media/video-controls.tsx` + `.css`, mounted by `MediaVideo controls` (case-study slots and the lightbox).

| Spec | Value |
| --- | --- |
| Bar | absolute, `z-index: 2` (the `.media-play` layer, above the enlarge button), inset `clamp(6px, 1.5vw, 12px)` from left, right and bottom; min-height 52px (44 + 2 x pad); padding `--vc-pad` 4px on all four sides; gap 4px; `--vc-radius` = `--radius-lg` |
| Surface | `--surface-container-low` + `--shadow-card` (same as the now-playing card), `--on-surface` text, `--text-xs` tabular-nums |
| Hit areas | buttons 44 x 44, `--vc-control-radius` = `--vc-radius` - `--vc-pad` = 8px (concentric with the bar, the nested-radii rule in `radii-shadows-borders.md`; same for the slider rows), transparent at rest, `--surface-container-high` on hover (fine pointer only), press scale 0.94; slider rows 44px tall, 4px `--radius-xs` track (`--slider-track`: `--on-surface` at 14%, 20% at Night), `--orb-gradient` fill and 12px thumb (as the now-playing scrubber), thumb scale 1.25 while dragging |
| Focus | `var(--focus-ring-w) solid var(--primary)` (paints 2px), offset 2px on every button and slider |
| Volume | mute button plus a 72px slider that opens on hover or focus-within of the pair (`--duration-short-5`, `--ease-decelerate`; no transition under reduced motion). 0-100%, arrows 5%, Page 10%, Home/End. Dragging to 0 mutes, raising unmutes, unmute restores the last audible level. Icon: muted, low (<50%), high. Hidden under `(hover: none)` (iOS ignores `volume`; mute stays) and below 360px viewport |
| Fade | opacity only, `--duration-short-5` (170ms) `--ease-decelerate`; hover and button feedback `--duration-short-3`; reduced motion: no transition and bar always shown |
| Reveal | `.media:hover`, `.wd-zoom:hover`, `:has(:focus-visible)` (keyboard focus only; a mouse-click focus must not hold it), `[data-scrubbing]`, `[data-intro]` (below); `(hover: none)` always shown |
| Intro (pf-3x9.107) | the bar arrives with the clip, so the reader learns it can be unmuted: it is rendered with `data-intro` (in the server markup too), has no fade-in of its own and rides the clip's entrance (drawer, page, scroll, lightbox flight). **Never gate its appearance** on `playing`, loading or an animation ending. Only the hide is timed: `CONTROLS_INTRO_MS` (3000ms, `controls-intro.ts`, the only copy), then out on the Fade row. That countdown starts when the clip is playing, 90% of the bar is on screen, any drawer around it is `data-phase="open"` and no ancestor has a finite animation running; a clip that never plays keeps its bar. Leaving the screen or hiding the tab before the end restarts the count on return; once it has run out the bar does not come back until the clip is opened again (remount, or the drawer closing). Each lightbox open is a new clip. A pause does not cut it short; hover, focus and scrubbing rules apply throughout. No visible change on touch or under reduced motion, where the bar is always shown. Built into `VideoControls`: do not add it per call site. Native (HLS) controls are the browser's and have no intro |
| Narrow | below 480px the total time is dropped |

Progress UI moves on transform only (pf-3x9.115.5): the fill is `scaleX`, the thumb a track-wide transparent mover with the dot at its right end, slid by `translateX((progress - 1) * 100%)`; both are inline transforms. No `left`, `width` or custom property carries progress (a variable written per frame restyles the subtree, and `left` forces layout: 51-69 layouts per scroll sweep and ~400 per hover at 4x CPU on niod-deciem). The volume slider's fill and thumb use the same transforms. The rAF loop runs only while the clip is playing, the bar is on screen (IntersectionObserver) and the bar is shown (hover, focus, intro, or scrubbing; read from `pointer-events` on each opacity `transitionrun`); otherwise `timeupdate`/`seeked`/`pause` keep the position right for when it returns. The time text and `aria-valuenow` change only when the displayed second changes. No React re-render per frame. The autoplay observer reads a `PlaybackHold` ref (`userPaused`, `scrubbing`) so it never resumes a clip the reader paused.

Poster: `<video poster>` always uses `poster.jpg`. `poster.avif` exists for the cover path. There is
no fade from poster to first frame.

### Hover-to-play is capability-gated (pf-ay5.24)

Anything that plays, warms, pauses or restyles media because a pointer is over a card (feature-card
hover play, the warm-up of side-card clips, the hover peek) goes through one check,
`src/lib/hover-capable.ts`: `canHover()` / `useHoverCapable()` (`(hover: hover) and (pointer: fine)`) AND
`isHoverPointer(event)` (`pointerType !== "touch"`). Touch never runs hover logic, so Android Chrome's
emulated mouse events after a tap (mouseover/enter, then mouseleave on the next tap) cannot play, pause or
warm a clip. The CSS counterpart: every `:hover` rule that touches video, poster, clip inset or stacking sits
inside `@media (hover: hover) and (pointer: fine)`; a tap-focused link must not restyle either, so use
`:focus-visible` / `:has(:focus-visible)`, never bare `:focus-within` (it matches after a tap and re-stacked
the tapped carousel card above the main card at step start). A new hover path imports the helper; it does not
copy the media query string.

The index grid is the one exception to the first half: its tiles go by the pointer alone (`src/lib/pointer-spot.ts`), so a
mouse works on a laptop whose primary input is its touch screen (motion.md, "Index pages: focus wall").

### No masks or clips over video (pf-ay5.24)

Android Chrome takes a `<video>` off its hardware path, and blinks it, when a `mask-image` (and
possibly a rounded or changing `clip-path`) lands on an ancestor, worst when it lands in the same
frame the clip mounts: the phone carousel's step fade did exactly that at every tap. Rule: **no
`mask-image` and no `clip-path` on any ancestor of a `<video>` that appears or changes when
the video mounts or plays.** Soften an edge with a sibling box painted above the media (the phone
stack's `.car-stack-blur`, a `BlurStack`, `pointer-events: none`; pf-ay5.29, pf-ay5.32), not with a
gradient in the surface colour: over the horizon glow that drew a visible bar. Round corners with a static
`border-radius` + `overflow: hidden` on the media wrapper (`.media`). Phone only so far; the
desktop row keeps its mask (`.car-row[data-stepping]`). Known follow-ups, still clipped over video:
the row's rectangular step `clip-path`, the animated rounded `clip-path` on `.fc-frame`
(feature-cards.css), (the phone top-edge mask on backward steps is gone, replaced by the top blur, pf-ay5.32). Do not add new ones.

**The phone stack's edges (pf-ay5.29 bottom, pf-ay5.32 top: same `.car-stack-blur` primitive, `data-edge`; the top replaced the video-ancestor mask on `.car-slide[data-edge-right] .car-frame`).** Desktop softens the viewport edge with a `BlurStack`. The phone's bottom edge uses the same primitive in a sibling box of the carousel section (`.car-stack-blur`), above the cards and below the dock, wider and taller than the card with its own feather masks on the blur bands (never on a video ancestor): no mask or clip on any ancestor of a `<video>`, `pointer-events: none`, `visibility: hidden` at rest (no layer over the playing clip), visible while `data-stepping`. A surface-coloured gradient is not an equal substitute: the page behind the stack is the horizon glow, tinted by phase and height, so a flat `--surface` ramp draws a visible bar (grey on a pink dusk). Verified on a real Android phone (2026-12-21).

### Carousel card still: one poster per card, peek to main (pf-ay5.24)

Every carousel card, peek or main, draws one `<img class="fc-media" src={poster}>` inside its `Face`
(`feature-cards/face.tsx`), portalled into the slide's `.car-content`. The slide keeps its DOM node across
a step, so the same `<img>` (same URL, already decoded, no second request) is the peek's picture and then
the main card's poster; the clip, when it mounts, fades in over it (`data-resume`). The peek is the same
card cropped by its slot (`--fc-i` / `--fc-bottom`, clip-path `round` radius), so the picture never
changes crop or element while the window grows. No `<video>` is ever mounted just to get a still. A work
with no poster uses the flat `cover.placeholder` surface. New card variants reuse `Face`; do not add a
second still. Local fixtures: regenerate `media/local/**/poster.jpg` from `video.mp4`'s first frame
(ffmpeg `-frames:v 1`) so a local poster equals the clip's first frame, as in production.

### Carousel posters: fetched one step ahead (pf-3x9.146)

A card must have its poster before the step that shows it, or it is blank for the length of the request.
One rule for every layout (`face.tsx`):

| Tier | Slots | When | How |
| --- | --- | --- | --- |
| Now (`posterNear`) | the visible slots, the next one, the last | with the page | the front card eager, the rest lazy |
| Ahead (`posterAhead`) | everything within `maxStep` (slots - 1) either way | once the front card's poster has loaded or failed | eager, `fetchpriority="low"` |

- `maxStep` (`carousel-math.ts`) is also what `step()` clamps joined presses to: change the travel and the
  fetching follows.
- `navigator.connection.saveData`: nothing ahead. Posters only; no video is fetched for this.
- First load, local media: 2 more posters on the phone stack, 4 more on the row.
- A failed poster shows the grey media tile (below) and is not retried.
- Known gap: on a network slower than the reach (a second far step, or a held key, inside one request) the
  arriving card shows its plain surface until the poster lands. There is no loading placeholder.

## Adaptive streaming (HLS)

A clip **longer than 20 s** is encoded as an adaptive ladder instead of one MP4 (`shouldUseHls`
in `scripts/post.ts`). `--hls` forces a ladder on a shorter clip, `--no-hls` keeps a single MP4
on a longer one; 20 s exactly still counts as short.

| Piece | Value |
| --- | --- |
| Ladder | 1080p `5000k`/`10000k`, 720p `2800k`/`5600k`, 480p `1200k`/`2400k` (maxrate/bufsize) |
| Rungs kept | those at or under the source height, so nothing is upscaled; under 480 the single rung is the source height, even-floored |
| Encode | one ffmpeg run: `split` → per-rung `scale=…:flags=lanczos,setsar=1`, libx264 `-crf 21 -preset slow -pix_fmt yuv420p` |
| Keyframes | `-force_key_frames "expr:gte(t,n_forced*2)" -sc_threshold 0`, so every segment starts on one |
| Segments | `-hls_time 4`, `fmp4`, `independent_segments`, `-hls_playlist_type vod` |
| Output | `master.m3u8`, then `v<rung>/index.m3u8`, `v<rung>/init_<rung>.mp4`, `v<rung>/segment_<n>.m4s` |
| Upload | `media/<id>/hls/<relative path>`, six at a time; `.m3u8` is `application/vnd.apple.mpegurl`, `.ts` is `video/mp2t`, `.m4s` is `video/iso.segment`, `.mp4` is `video/mp4`; R2, one-year immutable cache |
| Budget | warn over 60 MB, hard-fail over 150 MB, both before any upload |
| Manifest | `hls: { url, bytes, levels: [{ height, bandwidth }] }`; `levels` is read back from the master's `EXT-X-STREAM-INF` |

The manifest's required `mp4` stays: for an HLS clip it is a progressive encode at the **lowest
rung** with `+faststart`, so a browser with neither native HLS nor MSE still has a playable file.
The 10 MB MP4 cap applies to non-HLS clips only; the ladder has its own budget.

Playback (`src/components/media/media-video.tsx`):

- A clip with `hls` never autoplays and never loops. It shows the poster and native `controls`
  (keyboard reachable), keeps `playsInline`, and starts muted (pf-3x9.105).
- The library is fetched only after the IntersectionObserver first reports the frame at 25%:
  `hls.js/dist/hls.light.mjs`, pinned to `1.7.4`. A page of short loops never requests it.
- Path order follows the hls.js README: `Hls.isSupported()` first (MSE or ManagedMediaSource, so
  iOS 17.1+ included), then native `video.src` when `canPlayType` is non-empty (older iOS), then the
  mp4 `<source>`. `canPlayType` is not trusted on its own — Safari answers `"maybe"` and so does
  Chrome, which cannot demux HLS. Because `Hls.isSupported()` needs the import, the player first
  checks for `window.MediaSource` / `ManagedMediaSource` and skips the fetch when neither exists.
  `hls.destroy()` runs on unmount.
- Short loops are unchanged: muted, looping, autoplaying in view, and the reduced-motion button
  is still the only way in under `prefers-reduced-motion: reduce`.

## Canvas rendition

The WebGL grid draws its planes at roughly 111-197px, so a 1080p frame is wasted decode and
texture upload. When the main MP4 is taller than 480px, `pnpm post` also encodes `canvas.mp4`:
H.264, no audio, at most 480px tall, `-crf 24 -maxrate 650k -bufsize 1300k`, `+faststart`, uploaded
as `media/<id>/canvas.mp4` and recorded as `canvas: { url, bytes }` next to `mp4`.

- The canvas uses `canvas ?? mp4` (`src/components/canvas/infinite-canvas.tsx`).
- The live `/work/work-playground` study uses the same list as the dev prototype. An HLS piece has no `canvas` rendition, so its grid plane uses the progressive MP4 while the full-screen viewer uses the ladder.
- Clips already at or below 480p skip the extra encode, so the field is optional and absent for
  them; `validateManifest` accepts both shapes.
- The 16 existing clips over 480p were backfilled from `media/archive/<id>.webm`; only the new
  `canvas.mp4` files were uploaded. The archives themselves were not modified.

## Storage: R2 and local dev

`pnpm post` uploads to Cloudflare R2 over the S3 API (`@aws-sdk/client-s3`,
region `auto`, endpoint `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`). The
object key layout is unchanged: `media/<id>/...`. `R2_PUBLIC_BASE_URL` turns a
key into the public URL. Every upload sets the mapped content type and
`Cache-Control: public, max-age=31536000, immutable`.

The `<id>` prefix is content-addressed (`<slug>-sha256(original)[:10]`); the
individual file names are not hashes. Re-running the pipeline for the same
original writes the same keys, which is why the immutable cache is safe.

Credentials live in `.env.r2` (gitignored): `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL`.
A missing key is named in the error; values are never printed. See
`.env.r2.example`. `next.config.ts` hard-codes the public r2.dev host, so
production needs no `.env.r2` or R2 env var; `R2_PUBLIC_BASE_URL` remains an
optional override for a custom domain. The Blob host is gone now that every
rendered manifest points at R2. The former test fixtures that had no local
original were removed once they became the last Blob URLs.

### Archive master and rebuild

The media master is Dat's Google Drive, portfolio project assets, Optimized folder, plus the R2
bucket. No local working copy exists: the earlier one (a worktree's `media/inbox`) is gone.

The folder holds Dat's optimized exports (WebP stills, compressed MP4), not production masters.
They are the site's "originals" because `--original` serves them byte for byte. Many have a larger,
higher-quality file of the same name elsewhere in the project assets; use that for a new export,
never for a rebuild, since different bytes give a different id.

What it covers, checked 2026-12-24 by file name and size only (contents were not read):

- 82 of the 97 manifests match on name and recorded `source.bytes`: the 80 files of the 2026-11-28
  re-post, whose SHA-256 was verified against the folder then (pf-3xh.5), and 2 added later.
- `BeautyPlus_20260923102451269_save.webp` matches by name only; its manifest records no size.
- 14 are not in the folder, and no local copy of their source was found: `Motion-and-Stills-Grid.png`
  and the 13 `work-playground-loop*` clips (recorded by `scripts/capture-canvas-loop.mjs`).

To rebuild the matched files in R2 and their manifests, copy them out of the folder's subfolders,
flat, into a checkout's `media/inbox` (leave out files with no manifest) and run:

```
pnpm post --original --force --mirror-local --no-archive
```

`--original` uploads the files as-is (pf-3xh.12), so the rebuild reproduces the
current ids and keys.

`pnpm media:migrate-r2` is retired. It was the one-off Blob-to-R2 move and
re-encoded every original because it never passed `--original`, so a real run
would undo pf-3xh.12's as-is fullscreen originals. The older `media/archive`
copies match no current manifest.

### Local media

Browser, playback and performance tests must not pull production storage. Set
`MEDIA_ORIGIN=local`, populate `media/local/` with `pnpm post --local`, and
start the dev server. `src/lib/media.ts` rewrites every manifest URL to
`/media/local/<key>`; the dev-only `src/app/media/local/[...key]/route.ts`
serves the file with the same content type and byte ranges. The manifest still
records the production R2 URL.

## Alt text

- The manifest requires an `alt` string. `pnpm post` prompts for it, or takes `--alt` on a
  single-file run; a non-TTY run without `--alt` leaves it empty.
- `<Media alt="…">` overrides the manifest; `alt=""` marks the frame decorative
  (`media.tsx` `Media`).
- A video has no `alt` attribute: the string becomes `aria-label`, and an empty string omits it
  (`media-video.tsx` `MediaVideo`).
- A `Figure` caption is separate. It does not replace alt text, and alt should describe the frame,
  not repeat the caption.

## Audio

Audio is stripped at ingest unless `pnpm post` ran with `--audio`; the manifest records the result in
`hasAudio` (`scripts/post.ts`). A short loop is always muted and has no controls, so its
audio is never heard through `<Media>` today. An HLS clip is the exception: it plays through native
controls, starts muted, and the reader can unmute it (see Adaptive streaming above). Everything else needs a
component decision, not just a manifest flag.

## Audio tracks (self-hosted)

The now-playing track plays from a file in R2. The YouTube embed remains in code as the backend for
a build with no media base.

- Ingest: drop an `.mp3`, `.m4a` or `.ogg` in `media/inbox/` and run
  `pnpm post --only <file>` (add `--local` for `media/local/`). The file is stored as supplied at
  `media/<id>/audio.<ext>` (content types `audio/mpeg`, `audio/mp4`, `audio/ogg`), with the usual
  one-year immutable cache on R2. There is no manifest; the command prints the key. Locally the file
  lands at `media/local/media/<id>/audio.<ext>`. The original is archived, never deleted.
- Wiring: `NOW_PLAYING_TRACK.audioKey` in `src/components/home/now-playing-track.ts`. The player
  uses the audio backend when `audioUrlFor(track)` returns a URL, otherwise YouTube.
  `NEXT_PUBLIC_MEDIA_BASE` (set in `next.config.ts`) is `/media/local` under `MEDIA_ORIGIN=local` and
  the R2 public base otherwise (an https `R2_PUBLIC_BASE_URL`, else the constant host). A dev server
  without `MEDIA_ORIGIN=local` therefore streams from R2, so tests must set it.
- Live object: `media/door-to-the-cosmos-601b1958e1/audio.mp3`. The id is the filename
  `door to the cosmos.mp3` plus the content hash, so ingest under that name to reproduce the key.
  `pnpm media:delete-r2` protects it (`PROTECTED_MEDIA_IDS`).
- A failed load (404, CORS, network) puts the player in its error state, with a retry button and an
  "Open on YouTube" link. It does not switch backends by itself.
- **R2 CORS requirement.** The element is created with `crossOrigin="anonymous"` and feeds a Web
  Audio `AnalyserNode` (`src/components/player/audio-bands.ts`). A cross-origin file served without
  CORS headers is muted by `createMediaElementSource` and reads as zeros. The bucket answers
  `Access-Control-Allow-Origin: *` (checked 2026-12-09); if that is ever narrowed, keep the site
  origins allowed for `GET` and `HEAD`.
- Bands: `audioBands.getBands()` returns smoothed 0..1 `bass` (20-250 Hz), `mid` (250 Hz-2 kHz),
  `high` (2-12 kHz) and `energy`, all 0 when nothing plays. Under `prefers-reduced-motion` the four
  collapse to one slow energy value capped at 0.5. In dev builds `?tune=1` shows the four as read-only bars (the tuner is not in the production bundle).

## What fails the build

`getMedia` throws on:

- an id that does not match `^[a-z0-9][a-z0-9-]*$` (`src/lib/media.ts` `MEDIA_ID`, `getMedia`);
- no `content/media/<id>.json` (`media.ts` `getMedia`);
- a manifest that does not validate: id mismatch, unknown `kind`, non-integer or non-positive
  dimensions, non-`https` media URLs, empty `sources`, a `lqip` that is not an image data URI, a
  non-positive `duration`, a non-boolean `hasAudio`, an `hls` block whose `url` is not an https
  `.m3u8`, whose `bytes` is not a positive integer, or whose `levels` are empty or not positive
  (`media.ts` `readHls`, `validateManifest`), or a `canvas` block with a non-https url or non-positive bytes;
- an image manifest with no sources to draw (`media-image.tsx` `MediaImage`).

Manifests are read once per id per process (`media.ts` `listMedia`), so a newly posted file needs
a dev-server restart before a page can use it.

## Feed

`pnpm post --post` writes `content/posts/<date>-<slug>.mdx`, but no route renders those files yet.
The standalone feed is pending its design pass.

## Failed images

A failed image shows a flat `--surface-container-highest` tile, never the browser's broken-image
icon (pf-h2p.60). Draw it with `FallbackImg` (`src/components/media/fallback-img.tsx`) inside a
parent with the `media-tile` class; it also catches a failure that happened before hydration. The
homepage covers use it; case-study slots get the same grey from `.media`.
