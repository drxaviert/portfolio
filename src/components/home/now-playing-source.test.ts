import { afterEach, describe, expect, it, vi } from "vitest";
import { NOW_PLAYING_TRACK, audioUrlFor } from "./now-playing-track";

const R2_URL =
  "https://pub-45d68b9ea40441aeb7424d6b1a80a7c7.r2.dev/media/door-to-the-cosmos-601b1958e1/audio.mp3";

/** The URL the player gets from the real next.config under these env vars. */
async function configuredUrl(env: Record<string, string>) {
  // No `.env.r2` here, as on Vercel.
  vi.spyOn(process, "cwd").mockReturnValue("/no-such-root");
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.resetModules();
  const { default: config } = await import("../../../next.config");

  return audioUrlFor(NOW_PLAYING_TRACK, config.env?.NEXT_PUBLIC_MEDIA_BASE);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("now-playing audio source", () => {
  it("is the R2 object in a production build", async () => {
    expect(
      await configuredUrl({ MEDIA_ORIGIN: "", R2_PUBLIC_BASE_URL: "" }),
    ).toBe(R2_URL);
  });

  it("follows an R2_PUBLIC_BASE_URL override", async () => {
    expect(
      await configuredUrl({
        MEDIA_ORIGIN: "",
        R2_PUBLIC_BASE_URL: "https://media.example.com/",
      }),
    ).toBe(`https://media.example.com/${NOW_PLAYING_TRACK.audioKey}`);
  });

  it("stays on the local route under MEDIA_ORIGIN=local", async () => {
    expect(
      await configuredUrl({ MEDIA_ORIGIN: "local", R2_PUBLIC_BASE_URL: "" }),
    ).toBe(`/media/local/${NOW_PLAYING_TRACK.audioKey}`);
  });
});
