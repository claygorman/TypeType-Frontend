import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  disablePlaylistOffline,
  enablePlaylistOffline,
  fetchPlaylistOffline,
} from "../src/lib/api-playlist-offline";
import {
  offlineMediaSrc,
  playlistOfflinePollInterval,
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
  expect(summary).toEqual({ ready: 1, total: 4, pending: 2, pausedReason: PAUSED });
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
