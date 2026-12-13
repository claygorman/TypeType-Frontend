import { HardDrive, LoaderCircle, Pause, TriangleAlert } from "lucide-react";
import { playlistOfflineBadgeTitle } from "../lib/playlist-offline";
import { m } from "../paraglide/messages.js";
import type { PlaylistOfflineVideo } from "../types/playlist";

type Props = { video: PlaylistOfflineVideo };

function badgeLabel(video: PlaylistOfflineVideo): string | null {
  if (video.status === "ready") return m.ui_offline_ready();
  if (video.status === "downloading") return m.ui_offline_downloading();
  if (video.status === "failed") return m.ui_offline_failed();
  if (video.status === "queued" && video.error) return m.ui_offline_paused();
  return null;
}

export function PlaylistOfflineBadge({ video }: Props) {
  const label = badgeLabel(video);
  if (!label) return null;
  const Icon =
    video.status === "ready"
      ? HardDrive
      : video.status === "downloading"
        ? LoaderCircle
        : video.status === "failed"
          ? TriangleAlert
          : Pause;
  return (
    <span
      role="img"
      aria-label={label}
      title={video.error ? `${label}: ${video.error}` : (playlistOfflineBadgeTitle(video) ?? label)}
      className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/80 ring-1 ring-white/25 backdrop-blur ${
        video.status === "failed" ? "text-danger" : "text-white"
      }`}
    >
      <Icon
        className={`h-3 w-3 ${video.status === "downloading" ? "motion-safe:animate-spin" : ""}`}
        aria-hidden="true"
      />
    </span>
  );
}
