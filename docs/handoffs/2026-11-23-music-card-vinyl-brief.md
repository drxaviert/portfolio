# Task: Build the vinyl "Now playing" card prototype on the home page

Repo: Next.js portfolio. You are in your own git worktree on a new branch. Check that package.json exists before running pnpm. Run the dev server with `pnpm dev:log`, never piped `next dev`, because piped `next dev` hangs (next.js#96216). Pick a free port.

## Goal
Replace the GitHub-style contribution tracker in the home page's top-left card with an interactive vinyl music player. A visitor clicks play and hears a YouTube music video's audio. Keep `TrackerWidget` in the repo and swap only the usage in `src/components/home/home-layout.tsx` (~line 160). Do not delete the tracker files.

## Design source (read exact values from Paper, not from screenshots)
Paper file "portfolio" (id 01M6WKV32PWB1CH8KKRGGD5YW2):
- Page "Music card — explorations", artboard "07 – Vinyl / spinning disc": the Idle and Playing cards. Use get_jsx and get_computed_styles to get geometry: sleeve/artwork, disc with grooves and cream label, the label's marker tick, title, subtitle, time, and play button.
- Page "Music card — vinyl storyboard": 3 artboards, 13 frames. This is the motion spec. Read the timing text in each frame.
If you have no Paper MCP, use the summary below.

## Fit: must live in the existing top-left card
- The card container is in `src/components/home/tracker-widget.tsx:72-96`. Reuse it exactly: `ring-host` + `<RingLayers fill=…>`, `bg-surface-container-low`, `rounded-lg`, `--shadow-card`, and the same sizes. Resting sizes are 160×160 below md, 220×220 from md, and 275×276 at xl. Padding is 22px, or 26px from md.
- The Paper design is drawn at 275×276. Scale it to the smaller sizes with container query units (`cqw`) or proportional sizing. Do not use `transform: scale` on the card: scale and clip-path smeared the 1px ring edge (PR #94), so the hover ring must stay layout `inset`. Check that 160px still reads. At 160 you may hide the subtitle, but keep the title, time, and button.
- Use only the design tokens in `src/app/globals.css` (surface roles, on-surface, on-surface-variant, radii xs/sm/md/lg, Work Sans). Use no raw hex except the disc's near-black and the label's cream, and put those in CSS variables scoped to the component. The design must work in all four theme phases (Day, Dawn, Dusk, Night). At Night, give the disc a hairline rim `rgba(255,255,255,.08)`.

## Motion spec (storyboard summary)
1. Rest: the disc is mostly tucked behind the sleeve (about 40% visible). Time shows the duration. No spin.
2. Card hover: the existing ring hover stays as it is. The disc also peeks out 8px (scaled) over 200ms ease-out, and reverses from its current position on leave. Use CSS transitions, not keyframes.
3. Press on the play button: scale 0.95 over 100ms ease-out.
4. Slide out: on click, immediately (optimistically, while YouTube loads), translate the disc right to its Playing position over 450ms with cubic-bezier(0.23,1,0.32,1), and move the sleeve 6px left. Clicking during the slide reverses it from the current position.
5. Spin up: ramp from 0 to 33⅓ rpm (1.8s per revolution) over 600ms, ease-in. Crossfade the icon from play to pause with scale 0.9→1 over 150ms.
6. Playing: linear infinite spin. Elapsed time counts up in tabular numbers. A 2px progress arc around the disc edge (on-surface at 60%). Pointer leave does NOT stop playback.
7. Pause: the spin decays to 0 over 800ms ease-out (it coasts, it never snaps). The disc stays out and the time freezes.
8. Resume: ramp back up over 400ms from the current angle, with no reset.
9–10. Track end: stop the spin, wait 300ms, then slide the disc home over 400ms with cubic-bezier(0.77,0,0.175,1) and reset the time.
11. Loading: if the player isn't playing 1.5s after the click, show a small spinner in the button. If it errors (embed blocked or offline), slide home and show an "Open on YouTube ↗" link (12px, scaled).
12. `prefers-reduced-motion`: no slide and no spin. Use a 150ms opacity crossfade between the rest and playing layouts. The time and icon still update.
Implement the spin ramp and decay with the Web Animations API (an infinite rotation animation whose `playbackRate` you tween) or a rAF angle integrator. Never restart from 0°. Keep animation out of React renders: the time text may re-render once per second, the spin must not.

## Playback
- Use a hidden YouTube IFrame Player API embed (`youtube-nocookie.com`). Lazy-load the API script on first hover or focus of the card, not on page load. Don't hurt LCP.
- Put the track in a small config/content module: videoId, title "「不停的」", subtitle "Official Music Video · YouTube", and the duration (read it from the player once ready). Find the real YouTube video ID for 「不停的」 Official Music Video if you can do so reliably via web search. Otherwise use a clearly marked placeholder constant `TODO_VIDEO_ID` and test with any embeddable public music video ID, and say which one you used.
- Artwork: the sleeve uses the video's YouTube thumbnail (`i.ytimg.com/vi/<id>/hqdefault.jpg` via next/image or plain img, with the domain configured), falling back to the gradient from the Paper design.
- IMPORTANT: cacheComponents/Activity keeps hidden copies of the HomeScreen alive (/ and /work). There must never be two audible players. Pause playback when the card's copy becomes hidden, and re-sync state when it's revealed. Test by navigating / → /work → / at least 3 times while playing.

## Accessibility and touch
- A real `<button>` with `aria-label` "Play 「不停的」" / "Pause". A visible focus ring that follows the existing focus style. The button target is at least 40px at xl (use a hit-area extension at smaller sizes).
- An `aria-live="polite"` status is fine, but don't announce every second.
- The rest of the card stays hover-only (the home cards intentionally have no click). Only the button and the error link are interactive.
- Touch: there's no hover, so tapping the button goes straight to slide out.

## Quality bar (apply emil-design-eng / animate / choreograph principles)
Interruptible transitions; no `transition: all`; animate only transform and opacity; specific `will-change` only while animating; tabular-nums on times; no layout shift; works in both light and Night themes.

## Rules
- Debug from the root cause: reproduce first, form one hypothesis, make the smallest change. If three fixes fail, stop and report.
- Show evidence before claiming success: run `pnpm typecheck` (or tsc), `pnpm lint`, any existing tests, and `pnpm build`, and report the results. Load / in a browser, click play, confirm audio state via the player API, check the Activity multi-cycle, and check the 160/220/275 sizes.
- Commit on your branch with a clear message: a body with what, why, and decisions. Do NOT merge, push to main, or open a PR. Dat will review first.
- Leave the dev server running at the end and report its port.

## worker_done report (≤20 lines)
Branch, files changed, video ID used (real or placeholder), check outputs (typecheck/lint/build pass/fail), what you verified in the browser, dev server port, known gaps. No raw dumps.
