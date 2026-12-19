import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

/** Dev-only (pf-3x9.142): appends one JSON line per sample to .scratch/flash-log.jsonl. */
export async function POST(req: Request) {
  if (process.env.NODE_ENV !== "development") {
    return new Response("Not found", { status: 404 });
  }
  const body = (await req.json()) as { frames?: unknown[] };
  const dir = path.join(process.cwd(), ".scratch");
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, "flash-log.jsonl"), JSON.stringify(body) + "\n");
  return Response.json({ ok: true, frames: body.frames?.length ?? 0 });
}
