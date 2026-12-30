# Real work intake: turning a project into a case study

The portfolio exists to impress viewers and land a design engineer job. The author's work is motion
graphics: components, scripts and procedural systems built in After Effects, Cinema 4D and Houdini,
plus UI animation for SaaS videos. There is no interactive product work yet.

So every case study tells the same story — *I build systems that produce motion* — and each one
proves the system can live in a product by rebuilding its core idea as something interactive on the
web.

## Adding or removing a project

**Add to /work**

1. Media: `pnpm post` (section 1). For a local trial, `pnpm post --local` and `MEDIA_ORIGIN=local`: no credentials, no upload.
2. Study: `content/work/<slug>.mdx`, copied from a similar one. Required: `title`, `subtitle`, `role`, `summary`, `cover: media:<id>`.
   Usual: `year`, `thumb: media:<id>` (the clip hover plays; without it, a still) and `tags` (the pills; default `role`).
3. Stills: `pnpm media:thumb <id> --at <seconds>` for the `thumb:` id (else `cover:`), on a second that shows the piece.
4. Order: its line in `WORK_ORDER` (`src/lib/work.ts`). Without one it comes last, newest first.
5. Optional: `thumb.tileFocal` in the manifest if the grid crops the subject; `CANVAS_MEDIA` and `PROJECT_SLUGS`
   (`src/components/canvas/items.ts`) to put it on the Work Playground.

**Add to /play:** `content/play/<slug>.mdx`, an entry in `PLAY` (`src/lib/play.ts`), its `thumb` still in `public/thumbs/`.

**Remove:** `hidden: true` in the study keeps it for later. For good, take out the MDX file and its `WORK_ORDER` line (or `PLAY`
entry). If it was `FEATURED_SLUG` (`src/lib/work-order.ts`) name another; if it is on the canvas, `null` in `PROJECT_SLUGS`;
add a redirect in `next.config.ts` for its old address.

**Check:** `pnpm test` and the dev server's log, where lines starting `[work]` name a study missing from the order, an order line
with no study, or missing stills and the command to run. Then /work and /play as List and Grid.

**Automatic:** the page, rows of 2 and 3, filters (a pill with no study is not drawn), hover clip, phone list, next and previous,
homepage card, sitemap, 404 list. An MDX file in `content/work` is live as soon as it ships: a draft needs `hidden: true`.

**Drafts:** with `hidden: true` in its frontmatter a study may be in any state: fields missing or wrong, no media yet, even no
closing `---`. It is on no page, list or sitemap, its address is a 404, and one `[work]` line in the log says what is still
missing. Without it the file counts as public and has to be complete: `pnpm test`, the dev server and the build stop with a
message naming the file and the field. That includes a file whose frontmatter cannot be read, and a `hidden:` that is neither
`true` nor `false`: nobody can tell whether those are drafts, so they are never published on a guess nor dropped in silence.
The text below the frontmatter is compiled for every file, so it has to be valid MDX in a draft too.

## 1. Media

Images and video are encoded and hosted by `pnpm post`; only a small JSON manifest is committed.

### From the browser (the easy path)

With `pnpm dev` running, open `/dev/media`. Drop files anywhere on the page, or press **Upload
files**; each drop becomes a compact row where a caption, `--audio` for video and HLS
auto/force/off can be set, and Upload starts the existing pipeline one file at a time. When a card
appears, copy its `<Media>` tag from there. **Publish** commits and pushes the pending manifests when
the checkout is on `main` with only `content/media/` dirty, which deploys the site. Every `/dev/media`
route 404s in a production build.

### From the CLI

1. Drop the originals in `media/inbox/` (gitignored, like `media/archive/`).
2. Run `pnpm post` from the repo root. It needs Node 24, `ffmpeg` and `ffprobe` on `PATH`.
3. Commit `content/media/<id>.json` once the run prints `ok` for every file.

For each file in the inbox the script derives an id from the filename and a sha256 prefix, for
example `f874aa9e-71e7-4f6e-ac27-f084c7b7d08b-1-c-44e88e5097`, then:

- **Image:** AVIF and WebP at 640 / 1280 / 1920 / 2560 that fall below the source width, plus the
  source width itself; never upscaled. EXIF orientation is applied. A 16px WebP becomes the inline
  `lqip` blur.
- **Video:** H.264 MP4 at CRF 20, preset `slow`, `-movflags +faststart`, height capped at 1080;
  audio stripped unless `--audio`. AVIF and JPG posters from `--poster-at` (default 0). `--webm`
  adds a VP9 file.
- Uploads to `media/<id>/` on Cloudflare R2, with the mapped content type and a one-year
  immutable cache.
- Writes `content/media/<id>.json` and moves the original to `media/archive/<id>.<ext>`. The script
  never deletes an archived original.

Re-running skips a file whose manifest already exists. The id is content-addressed, so an unchanged
file is skipped and an edited file becomes a new id.

### Flags

| Flag | Effect |
| --- | --- |
| `--dry-run` | Encode in a temp directory and print what would upload and write; no uploads, files or credentials. |
| `--only <filename>` | Process just that inbox file; the dev library's queue uses it. A basename, not a path. |
| `--caption "<text>"` | Set the manifest's caption only; unlike `--post`, no post file is written. |
| `--alt "<text>"` | Alt text for a single-file inbox. With several files it is ignored and each file is prompted. |
| `--audio` | Keep the audio track: AAC 128k in the MP4, Opus 96k in the WebM. Default is to strip it. |
| `--webm` | Also encode a VP9 WebM. |
| `--poster-at <sec>` | Poster frame timestamp, default `0`. It must be inside the clip's duration. |
| `--post "<caption>"` | Also write `content/posts/<yyyy-mm-dd>-<slug>.mdx`, frontmatter only (`date`, `caption`, `media: [ids]`). |
| `--study <slug>` | Check that `content/work/<slug>.mdx` exists, then print `Paste into content/work/<slug>.mdx:` above a `<Figure><Media /></Figure>` snippet for each id ingested in the run; the slug does not filter. An unknown slug is a usage error before any encode or upload. |
| `--force` | Re-encode even when `content/media/<id>.json` already exists. The R2 migration uses it. |
| `--skip-existing` | HEAD each R2 object and leave an existing key untouched. |
| `--local` | Write the encoded objects to `media/local/` instead of R2; the manifest still records the R2 URL. Use this before R2 credentials exist, or to build a local test set. |
| `--mirror-local` | Upload to R2 and also copy every object to `media/local/`. The migration's `--local` uses this. |
| `--help`, `-h` | Print the flags and the environment notes. |

The script takes flags only; there are no positional arguments. Hidden files and unknown extensions
are skipped. A failure exits `1`, a usage error `2`.

### Reference an id from content

```mdx
<Figure media="f874aa9e-71e7-4f6e-ac27-f084c7b7d08b-1-c-44e88e5097" caption="The wall at the end of week two." />
```

`<Media id="…" />` works anywhere in a study, and `StepFigure` and `ContactSheet` take the same
`media` id. For the study hero and the featured card, set the frontmatter:

```yaml
cover: "media:isometric-22dc902537"
```

An unknown id, or a manifest that does not validate, fails the build — see
[media.md](../design-system/media.md).

### R2 credentials

Credentials live in `.env.r2` at the repo root (gitignored):
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`,
`R2_PUBLIC_BASE_URL`. Copy `.env.r2.example` and fill it from the bucket's S3
API token. `pnpm post` fails before encoding when a key is missing; the error
names the key and never prints a value. `--dry-run` and `--local` need no
credentials.

The bucket must be public through `R2_PUBLIC_BASE_URL`; uploads use the S3 API
at `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto`.

### Rebuild

`pnpm media:migrate-r2` is retired (pf-3xh.5). To rebuild R2 from the
originals, see "Archive master and rebuild" in `docs/design-system/media.md`.
Never download from the paused Blob store.

### Storage, tests and local media

- Target 2–6 MB per video loop. The script warns over 6 MB and fails over 10 MB.
- Images avoid Next's optimiser: widths are generated ahead of time and picked by the browser
  through `<picture>`/`srcset`. `next.config.ts` hard-codes the R2 public host, so no R2 env var is
  needed at build or runtime.
- Browser, playback and performance tests must use `MEDIA_ORIGIN=local` and files in `media/local/`
  (`pnpm post --local`). Never run them against production R2 or Blob.

### Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `Missing R2 configuration in .env.r2: …` | Fill the named key in `.env.r2` (or the environment). Values are never printed. |
| `403` or `AccessDenied` from R2 | The token is wrong or lacks object read/write on the bucket. Recreate it and update `.env.r2`. |
| `ffmpeg failed` / `spawn ffmpeg ENOENT` / `spawn ffprobe ENOENT` | `ffmpeg` and `ffprobe` are not on `PATH`. |
| `--poster-at … is past the … duration` | Pick a timestamp inside the clip. It is checked before encoding and before any upload. |
| `over the 10 MB cap` | Shorten the clip or re-encode the source at a higher CRF; the script has no CRF flag. |
| Safari playback or seeking on R2 | R2 answers Range requests with `206` and `Accept-Ranges: bytes`; the local route does the same. |
| Every file says `skip` | Each already has a manifest; a changed source file produces a new id, so the skip only means a safe re-run. `--force` overrides it. |

## 2. Intake

Everything for a project goes in `content/work/<slug>/`:

- Renders and video exports, before they are posted (originals end up in `media/archive/`)
- Screenshots of node graphs, expressions, rigs
- `notes.md` with rough notes (bullets are fine)

Never commit a source video or a full-size render: run it through the media steps above and reference
its id. The orchestrator lists what is there and what is missing.

## 3. Interview

The orchestrator asks 5–8 short, specific questions grounded in that material:

- What was the brief or problem?
- What are the system's inputs and controls?
- What was parameterized, and what was hand-animated?
- Which tools or scripts were built to avoid manual work?
- What broke?
- Which options were rejected, and why?

The answers become the story.

## 4. Outline

Order the decision points. Each one needs one piece of evidence: a before/after, a rejected option, a
node graph, a parameter sweep. Choose the single key moment for the featured home card.

## 5. Build

Same loop as all site work: a DeepSeek worker in its own worktree and port builds a dev proto with
variant toggles:

- The MDX case study at `/work/<slug>` — narrow text column, wide media breakouts, captions,
  footnotes, and a decision table or step-through figure where useful.
- **One** interactive web translation of the core system. A Houdini or C4D procedural setup becomes
  a three.js/canvas scene with live parameter controls; a SaaS promo UI animation becomes a real
  clickable component.
- The featured-card scene for the key moment.

The author picks variants, then we merge. Motion specs are logged to `docs/design-system/motion.md`.

## 6. Next project

Case studies chain to each other in the order set in the content index.

## Presentation references

The site follows Emil Kowalski (emilkowal.ski) and Rauno Freiberg (rauno.me): restraint, small
polished interaction demos, little text. Each case study's interactive translation follows Bartosz
Ciechanowski (ciechanow.ski) — live parameter sliders that expose the system the way a procedural rig
exposes controls — with Josh Comeau (joshwcomeau.com) as the model for inline UI-animation demos.
Avoid scroll-jacking, long intro loaders, and game-style portfolios (e.g. Bruno Simon) that delay
reaching the work.

## Principles

- Lead with the interactive piece; the reasoning follows.
- Label original work honestly as video/render work, and the web piece as a rebuild.
- Focus on the system, not the shot: inputs, parameters, tools.
- Anti-goal: walls of process text, or generic discover/define/deliver templates.
- Until real work exists, gray placeholders and generic faux-UI scenes (`/dev/proto/faux-ui`) hold
  the slots.
