import type { PlaylistOffline, PlaylistOfflineVideo } from "../types/playlist";
import { API_BASE } from "./env";
import type { MediaSrc } from "./vidstack";

const ACTIVE_POLL_MS = 5_000;
const PAUSED_POLL_MS = 60_000;

export type PlaylistOfflineSummary = {
  ready: number;
  total: number;
  pending: number;
  pausedReason: string | null;
};

function isPending(video: PlaylistOfflineVideo): boolean {
  return video.status === "queued" || video.status === "downloading";
}

// The server keeps videos queued with an error message while it has paused downloads (e.g. disk full).
function isPaused(video: PlaylistOfflineVideo): boolean {
  return video.status === "queued" && Boolean(video.error);
}

export function summarizePlaylistOffline(videos: PlaylistOfflineVideo[]): PlaylistOfflineSummary {
  const tracked = videos.filter((video) => video.status !== "none");
  return {
    ready: tracked.filter((video) => video.status === "ready").length,
    total: tracked.length,
    pending: tracked.filter(isPending).length,
    pausedReason: tracked.find(isPaused)?.error ?? null,
  };
}

export function playlistOfflinePollInterval(data: PlaylistOffline | undefined): number | false {
  if (!data?.available || !data.enabled) return false;
  const pending = data.videos.filter(isPending);
  if (pending.length === 0) return false;
  return pending.every(isPaused) ? PAUSED_POLL_MS : ACTIVE_POLL_MS;
}

// The server sends a server-relative path such as `/api/offline-media/{key}`; an API-relative
// `offline-media/{key}` or an absolute URL are accepted as well.
export function resolveOfflineMediaUrl(value: string, apiBase: string = API_BASE): string {
  if (/^https?:\/\//.test(value)) return value;
  if (!value.startsWith("/")) return `${apiBase.replace(/\/$/, "")}/${value}`;
  if (!/^https?:\/\//.test(apiBase)) return value;
  return new URL(value, apiBase).href;
}

export function offlineMediaSrc(value: string | undefined, type?: string): MediaSrc | null {
  if (!value) return null;
  return {
    src: resolveOfflineMediaUrl(value),
    type: type === "video/webm" ? "video/webm" : "video/mp4",
  };
}
