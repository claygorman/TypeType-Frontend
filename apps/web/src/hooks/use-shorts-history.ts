import { type RefObject, useEffect, useRef } from "react";
import type { VideoStream } from "../types/stream";
import { useAuth } from "./use-auth";
import { useHistory } from "./use-history";

const WATCHED_AFTER_SECONDS = 10;
const POLL_MS = 500;

// Shorts were never added to watch history, so the Shorts feed (which skips
// history) kept serving the same ones. Count a short as watched after 10 s of
// actual playback, or half of it when it is shorter. Paused or loading time
// does not count, so swiping past a short leaves it in the feed.
export function useShortsHistory(
  active: VideoStream | undefined,
  ready: boolean,
  playerRef: RefObject<HTMLElement | null>,
): void {
  const { isAuthed } = useAuth();
  const { add } = useHistory();
  const addRef = useRef(add.mutate);
  addRef.current = add.mutate;
  const recordedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthed || !ready || !active) return;
    if (recordedRef.current === active.id) return;
    const needed =
      active.duration > 0
        ? Math.min(WATCHED_AFTER_SECONDS, active.duration / 2)
        : WATCHED_AFTER_SECONDS;
    let playedSeconds = 0;
    const timer = window.setInterval(() => {
      const video = playerRef.current?.querySelector("video");
      if (!video || video.paused || video.ended || video.readyState < 3) return;
      playedSeconds += POLL_MS / 1000;
      if (playedSeconds < needed) return;
      window.clearInterval(timer);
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
        progress: Math.round(video.currentTime),
      });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, isAuthed, playerRef, ready]);
}
