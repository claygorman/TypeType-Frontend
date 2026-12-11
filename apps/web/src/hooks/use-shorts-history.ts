import { useEffect, useRef } from "react";
import type { VideoStream } from "../types/stream";
import { useAuth } from "./use-auth";
import { useHistory } from "./use-history";

const RECORD_AFTER_MS = 3_000;

// Shorts were never added to watch history, so the Shorts feed (which skips
// history) kept serving the same ones. Record a short once it has been on
// screen and loaded for a few seconds, like the watch page does on open.
export function useShortsHistory(active: VideoStream | undefined, ready: boolean): void {
  const { isAuthed } = useAuth();
  const { add } = useHistory();
  const addRef = useRef(add.mutate);
  addRef.current = add.mutate;
  const recordedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthed || !ready || !active) return;
    if (recordedRef.current === active.id) return;
    const timer = window.setTimeout(() => {
      recordedRef.current = active.id;
      addRef.current({
        url: active.id,
        title: active.title,
        thumbnail: active.rawThumbnail,
        channelName: active.channelName,
        channelUrl: active.channelUrl ?? "",
        channelAvatar: active.rawChannelAvatar,
        duration: active.duration,
        publishedAt: active.publishedAt,
        viewCount: active.views,
        progress: 0,
      });
    }, RECORD_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [active, isAuthed, ready]);
}
