# Drag canvas (Work Playground)

Route: `/work/work-playground` (`CanvasReader` -> `InfiniteCanvas`; dev proto at `/dev/proto/canvas`).

## Content

- `CANVAS_MEDIA` in `src/components/canvas/items.ts`: the Optimized-folder set, grouped by project.
- Files from a project's `not-canvas` subfolder have manifests but stay off the canvas.

## Grouping

- `clusterLayout` (`src/components/canvas/clusters.ts`) fills every grid cell; each project
  grows as one 4-connected patch of cells. No offsets: tiles sit on the grid with a uniform gutter.
- Patches are seeded centre-out in viewport units, so the layout re-flows on live resize.
- Single-item projects are single cells; large projects (Personal) form large patches.

## Featured order

- `FEATURED_PROJECTS`: Google, NIOD, Tribeca Film Festival, Ordinary, Cash App are seeded first,
  so the first view (1440x900) shows them around the centre.

## Actions

- Drag/scroll pans; click a tile opens the focus viewer; arrow keys glide to the adjacent tile.
- In the viewer, ArrowLeft / ArrowRight step in `items` order and wrap; a held key is one step. The frame glides to the next
  work's size while the two crossfade (`docs/design-system/lightbox-switch.md`). Keys wait until the tile has landed.
- An open work is fitted to the room between the nav and its chip and stands in the middle of it, never under either, at
  most 88% × 80% of the panel (`src/components/lightbox/area.css`). The WebGL tile and the viewer's frame use the same box.
- Viewer project chip (`ProjectChip`, `focus-viewer.tsx`): a Next `Link` to
  `projectHref(project)` (`/work/<slug>`). A press that moves more than
  `PAN_TUNING.click.maxDistancePx` is a drag and does not navigate.
- Projects without a case study (Infiniti, Attitude) render a plain label.

## States

- Chip: hover (hover-capable pointers only), press scale 0.97, focus-visible ring, 44px hit area.
- Hover tag (`.cv-hover-tag`): after 200ms a pill names the tile's project; `pointer-events: none`, hidden on touch.
- Media: tiles play `canvas.mp4`; the viewer plays the full-size `video.mp4` / widest image (`fullResSource`).
  `pnpm post --original` uploads that file byte-for-byte (SHA-256 verified), with no HLS or size caps.
