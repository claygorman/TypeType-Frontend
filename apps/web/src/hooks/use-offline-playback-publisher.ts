import { useEffect, useMemo } from "react";
import { offlineCopyInfo } from "../lib/playlist-offline";
import { useOfflinePlaybackStore } from "../stores/offline-playback-store";
import type { VideoStream } from "../types/stream";

// No clear on unmount: the persistent player keeps playing the same source after the watch page closes, and the
// next layout that mounts publishes its own state.
export function useOfflinePlaybackPublisher(stream: VideoStream, active: boolean) {
  const { height, fps, codec, sizeBytes, savedAt, playlists } = offlineCopyInfo(stream);
  // The stream object is rebuilt on refetch; compare the playlists by content so the store only changes when they do.
  const playlistsKey = JSON.stringify(playlists);
  const stablePlaylists = useMemo(
    () => JSON.parse(playlistsKey) as typeof playlists,
    [playlistsKey],
  );
  useEffect(() => {
    const store = useOfflinePlaybackStore.getState();
    if (active)
      store.setActive({ height, fps, codec, sizeBytes, savedAt, playlists: stablePlaylists });
    else store.clear();
  }, [active, height, fps, codec, sizeBytes, savedAt, stablePlaylists]);
}
