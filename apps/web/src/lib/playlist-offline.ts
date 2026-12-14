import { formatBytes } from "../components/download-options";
import { m } from "../paraglide/messages.js";
import { getLocale } from "../paraglide/runtime.js";
import type { OfflineCopyInfo } from "../stores/offline-playback-store";
import type { PlaylistOffline, PlaylistOfflineVideo } from "../types/playlist";
import type { VideoStream } from "../types/stream";
import { API_BASE } from "./env";
import { codecFamily } from "./quality-utils";
import type { MediaSrc } from "./vidstack";

const ACTIVE_POLL_MS = 5_000;
const PAUSED_POLL_MS = 60_000;

export type PlaylistOfflineSummary = {
  ready: number;
  total: number;
  pending: number;
  failed: number;
  pausedReason: string | null;
  /** The video downloading right now, if any. */
  current: PlaylistOfflineVideo | null;
  /** 0..1 including the current video's partial progress; null when nothing is pending. */
  fraction: number | null;
};

function isPending(video: PlaylistOfflineVideo): boolean {
  return video.status === "queued" || video.status === "downloading";
}

// The server keeps videos queued with an error message while it has paused downloads (e.g. disk full).
function isPaused(video: PlaylistOfflineVideo): boolean {
  return video.status === "queued" && Boolean(video.error);
}

function clampPercent(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(Math.min(100, Math.max(0, value)));
}

export function summarizePlaylistOffline(videos: PlaylistOfflineVideo[]): PlaylistOfflineSummary {
  const tracked = videos.filter((video) => video.status !== "none");
  const ready = tracked.filter((video) => video.status === "ready").length;
  const pending = tracked.filter(isPending).length;
  const current = tracked.find((video) => video.status === "downloading") ?? null;
  const partial = (clampPercent(current?.progressPercent) ?? 0) / 100;
  const fraction =
    pending > 0 && tracked.length > 0 ? Math.min(1, (ready + partial) / tracked.length) : null;
  return {
    ready,
    total: tracked.length,
    pending,
    failed: tracked.filter((video) => video.status === "failed").length,
    pausedReason: tracked.find(isPaused)?.error ?? null,
    current,
    fraction,
  };
}

export function formatOfflineEta(seconds: number, locale: string = getLocale()): string {
  const total = Math.max(1, Math.round(seconds));
  const unit = (value: number, name: "second" | "minute" | "hour") =>
    new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "short" }).format(
      value,
    );
  if (total < 60) return unit(total, "second");
  if (total < 3600) return unit(Math.round(total / 60), "minute");
  const hours = Math.floor(total / 3600);
  const minutes = Math.round((total % 3600) / 60);
  return minutes > 0 ? `${unit(hours, "hour")} ${unit(minutes, "minute")}` : unit(hours, "hour");
}

/** Native `title` text for the playlist's Keep-on-server button: one fact per line. */
export function playlistOfflineTitle(
  data: PlaylistOffline,
  titles: ReadonlyMap<string, string> = new Map(),
): string {
  const summary = summarizePlaylistOffline(data.videos);
  const count = m.ui_offline_tip_count({ ready: summary.ready, total: summary.total });
  const lines = [
    data.readyBytes && data.readyBytes > 0 ? `${count} · ${formatBytes(data.readyBytes)}` : count,
  ];
  const current = summary.current;
  if (current) {
    const title = titles.get(current.url) || current.url;
    const percent = clampPercent(current.progressPercent);
    const eta = current.etaSeconds;
    if (percent === null) lines.push(m.ui_offline_tip_downloading({ title }));
    else if (typeof eta === "number" && eta > 0)
      lines.push(m.ui_offline_tip_downloading_eta({ title, percent, time: formatOfflineEta(eta) }));
    else lines.push(m.ui_offline_tip_downloading_percent({ title, percent }));
  }
  if (summary.pausedReason) lines.push(summary.pausedReason);
  if (summary.failed > 0) lines.push(m.ui_offline_tip_failed({ count: summary.failed }));
  return lines.join("\n");
}

/** Native `title` text for one video's offline badge, or null when the badge has nothing extra to say. */
export function playlistOfflineBadgeTitle(video: PlaylistOfflineVideo): string | null {
  if (video.status === "ready") {
    const parts: string[] = [m.ui_offline_tip_on_server()];
    if (video.height && video.height > 0) parts.push(`${video.height}p`);
    if (video.sizeBytes && video.sizeBytes > 0) parts.push(formatBytes(video.sizeBytes));
    return parts.join(" · ");
  }
  if (video.status === "downloading") {
    const percent = clampPercent(video.progressPercent);
    return percent === null ? null : m.ui_offline_tip_badge_percent({ percent });
  }
  return null;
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

export function offlineCopyInfo(stream: VideoStream): OfflineCopyInfo {
  return {
    height: stream.offlineMediaHeight ?? null,
    fps: stream.offlineMediaFps ?? null,
    codec: stream.offlineMediaCodec ?? null,
    sizeBytes: stream.offlineMediaSizeBytes ?? null,
    savedAt: stream.offlineMediaSavedAt ?? null,
    playlists: stream.offlineMediaPlaylists ?? [],
  };
}

/** "1080p60" when the copy is above 30 fps, "1080p" otherwise; null when the height is unknown. */
export function offlineQualityLabel(info: Pick<OfflineCopyInfo, "height" | "fps">): string | null {
  if (!info.height || info.height <= 0) return null;
  return info.fps && info.fps > 30 ? `${info.height}p${info.fps}` : `${info.height}p`;
}

/** Same shape as the SABR Format row: "H.264 1080p60". */
export function offlineFormatLabel(info: OfflineCopyInfo): string | null {
  const quality = offlineQualityLabel(info);
  const codec = info.codec ? (codecFamily(info.codec) ?? info.codec.toUpperCase()) : null;
  if (!quality || !codec) return null;
  return `${codec} ${quality}`;
}

/** The copy's details on one line, like "1080p60 · H.264 · 766 MB"; null when nothing is known. */
export function offlineCopySummary(info: OfflineCopyInfo): string | null {
  const codec = info.codec ? (codecFamily(info.codec) ?? info.codec.toUpperCase()) : null;
  const size = info.sizeBytes && info.sizeBytes > 0 ? formatBytes(info.sizeBytes) : null;
  const parts = [offlineQualityLabel(info), codec, size].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Short localised date the copy was saved, such as "Dec 13, 2026"; null when unknown. */
export function offlineSavedLabel(
  savedAt: number | null,
  locale: string = getLocale(),
): string | null {
  if (!savedAt || savedAt <= 0) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(savedAt));
}

/** The Playlists row value: the name when there is one playlist, otherwise how many. */
export function offlinePlaylistsHint(playlists: readonly { name: string }[]): string {
  const [only] = playlists;
  return playlists.length === 1 && only ? only.name : String(playlists.length);
}
