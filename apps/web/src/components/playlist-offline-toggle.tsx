import { HardDrive, HardDriveDownload } from "lucide-react";
import { useMemo, useState } from "react";
import { usePlaylistOffline } from "../hooks/use-playlist-offline";
import { playlistOfflineTitle, summarizePlaylistOffline } from "../lib/playlist-offline";
import { m } from "../paraglide/messages.js";
import { ConfirmModal } from "./confirm-modal";

type Props = {
  playlistId: string;
  /** The playlist's own videos, used to name the one downloading in the tooltip. */
  videos?: ReadonlyArray<{ url: string; title: string }>;
};

export function PlaylistOfflineToggle({ playlistId, videos }: Props) {
  const { data, toggle } = usePlaylistOffline(playlistId);
  const [confirmingOff, setConfirmingOff] = useState(false);
  const [deleteFiles, setDeleteFiles] = useState(false);
  const titles = useMemo(
    () => new Map((videos ?? []).map((video) => [video.url, video.title])),
    [videos],
  );
  if (!data?.available) return null;

  const summary = summarizePlaylistOffline(data.videos);
  const progress = m.ui_offline_progress({ ready: summary.ready, total: summary.total });
  const Icon = data.enabled && summary.pending === 0 ? HardDrive : HardDriveDownload;
  const fill = data.enabled ? summary.fraction : null;

  return (
    <>
      {data.enabled && summary.pausedReason && (
        <span className="max-w-56 truncate text-fg-soft text-xs" title={summary.pausedReason}>
          {summary.pausedReason}
        </span>
      )}
      <button
        type="button"
        aria-pressed={data.enabled}
        disabled={toggle.isPending}
        onClick={() => (data.enabled ? setConfirmingOff(true) : toggle.mutate({ enabled: true }))}
        title={data.enabled ? playlistOfflineTitle(data, titles) : undefined}
        className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-lg border px-3 py-1.5 font-medium text-xs transition-colors hover:bg-surface-strong disabled:opacity-60 ${
          data.enabled ? "border-accent text-fg" : "border-border-strong text-fg"
        }`}
      >
        {fill !== null && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 rounded-[inherit] bg-accent/15 transition-[width] duration-700 ease-out"
            style={{ width: `${(fill * 100).toFixed(1)}%` }}
          />
        )}
        <Icon className="relative h-3.5 w-3.5" aria-hidden="true" />
        <span className="relative">{data.enabled ? progress : m.ui_offline_keep()}</span>
      </button>
      {confirmingOff && (
        <ConfirmModal
          title={m.ui_offline_stop_title()}
          description={m.ui_offline_stop_description()}
          confirmLabel={m.ui_offline_stop()}
          onConfirm={() => {
            setConfirmingOff(false);
            toggle.mutate({ enabled: false, deleteFiles });
            setDeleteFiles(false);
          }}
          onCancel={() => setConfirmingOff(false)}
        >
          <label className="flex cursor-pointer items-center gap-2 text-fg-muted text-xs">
            <input
              type="checkbox"
              checked={deleteFiles}
              onChange={(event) => setDeleteFiles(event.target.checked)}
              className="accent-accent"
            />
            {m.ui_offline_delete_files()}
          </label>
        </ConfirmModal>
      )}
    </>
  );
}
