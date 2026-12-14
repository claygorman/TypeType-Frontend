import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  disablePlaylistOffline,
  enablePlaylistOffline,
  fetchPlaylistOffline,
} from "../src/lib/api-playlist-offline";
import {
  formatOfflineEta,
  offlineCopySummary,
  offlineFormatLabel,
  offlineMediaSrc,
  offlinePlaylistsHint,
  offlineQualityLabel,
  offlineSavedLabel,
  playlistOfflineBadgeTitle,
  playlistOfflinePollInterval,
  playlistOfflineTitle,
  resolveOfflineMediaUrl,
  summarizePlaylistOffline,
} from "../src/lib/playlist-offline";
import { useAuthStore } from "../src/stores/auth-store";
import type { PlaylistOfflineVideo } from "../src/types/playlist";

function video(
  status: PlaylistOfflineVideo["status"],
  error: string | null = null,
): PlaylistOfflineVideo {
  return { url: `https://youtu.be/${status}`, status, sizeBytes: null, error };
}

const PAUSED = "Paused: server disk is 90% full";

test("summarizes progress and surfaces the pause reason", () => {
  const summary = summarizePlaylistOffline([
    video("ready"),
    video("downloading"),
    video("queued", PAUSED),
    video("failed", "boom"),
    video("none"),
  ]);
  expect(summary).toMatchObject({
    ready: 1,
    total: 4,
    pending: 2,
    failed: 1,
    pausedReason: PAUSED,
  });
  expect(summary.current?.status).toBe("downloading");
});

test("fills by ready videos plus the current video's progress, and not at all when idle", () => {
  const downloading = { ...video("downloading"), progressPercent: 50 };
  expect(
    summarizePlaylistOffline([video("ready"), downloading, video("queued"), video("queued")])
      .fraction,
  ).toBeCloseTo(1.5 / 4);
  expect(summarizePlaylistOffline([video("ready"), video("queued")]).fraction).toBe(0.5);
  expect(summarizePlaylistOffline([video("ready"), video("failed")]).fraction).toBeNull();
});

test("button title lists count, size, the current download, the pause reason and failures", () => {
  const current = {
    ...video("downloading"),
    url: "https://youtu.be/b",
    progressPercent: 72,
    etaSeconds: 24,
  };
  const data = {
    available: true,
    enabled: true,
    readyBytes: 2.4 * 1024 ** 3,
    videos: [video("ready"), current, video("queued", PAUSED), video("failed", "boom")],
  };
  const title = playlistOfflineTitle(data, new Map([["https://youtu.be/b", "My video"]]));
  expect(title.split("\n")).toEqual([
    "1 of 4 on the server · 2.40 GB",
    `Downloading: My video — 72%, about ${formatOfflineEta(24)} left`,
    PAUSED,
    "1 failed",
  ]);
  const idle = playlistOfflineTitle({ available: true, enabled: true, videos: [video("queued")] });
  expect(idle).toBe("0 of 1 on the server");
});

test("eta reads in seconds, minutes, then hours", () => {
  expect(formatOfflineEta(24, "en")).toContain("24");
  expect(formatOfflineEta(150, "en")).toContain("3");
  expect(formatOfflineEta(3_900, "en")).toMatch(/1.*5/);
});

test("badge title shows height and size when ready, percent while downloading", () => {
  const ready = { ...video("ready"), height: 1080, sizeBytes: 812 * 1024 ** 2 };
  expect(playlistOfflineBadgeTitle(ready)).toBe("On the server · 1080p · 812 MB");
  expect(playlistOfflineBadgeTitle({ ...video("downloading"), progressPercent: 72 })).toBe(
    "Downloading — 72%",
  );
  expect(playlistOfflineBadgeTitle(video("downloading"))).toBeNull();
});

test("polls fast while downloading, slowly while paused, and stops when idle", () => {
  const base = { available: true, enabled: true };
  expect(playlistOfflinePollInterval({ ...base, videos: [video("downloading")] })).toBe(5_000);
  expect(playlistOfflinePollInterval({ ...base, videos: [video("queued")] })).toBe(5_000);
  expect(playlistOfflinePollInterval({ ...base, videos: [video("queued", PAUSED)] })).toBe(60_000);
  expect(playlistOfflinePollInterval({ ...base, videos: [video("ready"), video("failed")] })).toBe(
    false,
  );
  expect(playlistOfflinePollInterval({ ...base, enabled: false, videos: [video("queued")] })).toBe(
    false,
  );
  expect(playlistOfflinePollInterval(undefined)).toBe(false);
});

test("resolves server-relative, API-relative and absolute offline media URLs", () => {
  expect(resolveOfflineMediaUrl("/api/offline-media/abc", "/api")).toBe("/api/offline-media/abc");
  expect(resolveOfflineMediaUrl("offline-media/abc", "/api/")).toBe("/api/offline-media/abc");
  expect(resolveOfflineMediaUrl("/api/offline-media/abc", "https://tt.example/api")).toBe(
    "https://tt.example/api/offline-media/abc",
  );
  expect(resolveOfflineMediaUrl("https://cdn.example/v.mp4", "/api")).toBe(
    "https://cdn.example/v.mp4",
  );
  expect(offlineMediaSrc(undefined)).toBeNull();
  expect(offlineMediaSrc("/api/offline-media/abc")).toEqual({
    src: "/api/offline-media/abc",
    type: "video/mp4",
  });
});

const originalFetch = globalThis.fetch;
let calls: { url: string; method: string }[] = [];
let status = 200;
const body = { available: true, enabled: true, videos: [video("ready")] };

beforeEach(() => {
  calls = [];
  status = 200;
  useAuthStore.getState().setToken("playlist-offline-test");
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), method: init?.method ?? "GET" });
    return status === 200 ? Response.json(body) : Response.json({ error: "x" }, { status });
  };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  useAuthStore.getState().setSignedOut();
});

test("talks to the playlist offline endpoint", async () => {
  expect(await fetchPlaylistOffline("p 1")).toEqual(body);
  await enablePlaylistOffline("p 1");
  await disablePlaylistOffline("p 1", true);
  expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
    "GET /api/playlists/p%201/offline",
    "PUT /api/playlists/p%201/offline",
    "DELETE /api/playlists/p%201/offline?deleteFiles=true",
  ]);
});

test("treats a 404 as an instance without the feature", async () => {
  status = 404;
  expect(await fetchPlaylistOffline("p1")).toEqual({
    available: false,
    enabled: false,
    videos: [],
  });
  status = 500;
  await expect(fetchPlaylistOffline("p1")).rejects.toThrow();
});

test("server copy labels name height, fps above 30, codec family and size", () => {
  expect(offlineQualityLabel({ height: 1080, fps: 60 })).toBe("1080p60");
  expect(offlineQualityLabel({ height: 1080, fps: 30 })).toBe("1080p");
  expect(offlineQualityLabel({ height: null, fps: 60 })).toBeNull();
  const info = {
    height: 1080,
    fps: 60,
    codec: "avc1.640028",
    sizeBytes: 766 * 1024 ** 2,
    savedAt: null,
    playlists: [],
  };
  expect(offlineFormatLabel(info)).toBe("H.264 1080p60");
  expect(offlineFormatLabel({ ...info, codec: "vp09" })).toBe("VP9 1080p60");
  expect(offlineFormatLabel({ ...info, codec: null })).toBeNull();
  expect(offlineCopySummary(info)).toBe("1080p60 · H.264 · 766 MB");
  expect(offlineCopySummary({ ...info, sizeBytes: null, codec: "vp09" })).toBe("1080p60 · VP9");
  expect(offlineCopySummary({ height: null, fps: null, codec: null, sizeBytes: null })).toBeNull();
});

test("server copy details menu: saved date and the playlists row value", () => {
  const savedAt = Date.UTC(2026, 11, 13, 12);
  expect(offlineSavedLabel(savedAt, "en-US")).toBe("Dec 13, 2026");
  expect(offlineSavedLabel(null)).toBeNull();
  expect(offlinePlaylistsHint([{ name: "Music" }])).toBe("Music");
  expect(offlinePlaylistsHint([{ name: "Music" }, { name: "Mixes" }, { name: "Talks" }])).toBe("3");
});
