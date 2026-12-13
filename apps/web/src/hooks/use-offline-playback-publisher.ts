import { useEffect } from "react";
import { offlineCopyInfo } from "../lib/playlist-offline";
import { useOfflinePlaybackStore } from "../stores/offline-playback-store";
import type { VideoStream } from "../types/stream";

// No clear on unmount: the persistent player keeps playing the same source after the watch page closes, and the
// next layout that mounts publishes its own state.
export function useOfflinePlaybackPublisher(stream: VideoStream, active: boolean) {
  const { height, fps, codec, sizeBytes } = offlineCopyInfo(stream);
  useEffect(() => {
    const store = useOfflinePlaybackStore.getState();
    if (active) store.setActive({ height, fps, codec, sizeBytes });
    else store.clear();
  }, [active, height, fps, codec, sizeBytes]);
}
