import { Clock3, EyeOff, MessageCircle, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useBlocked } from "../hooks/use-blocked";
import { useBlockedFilter } from "../hooks/use-blocked-filter";
import { useShareUrl } from "../hooks/use-share-url";
import { useVideoReaction, type VideoReaction } from "../hooks/use-video-reaction";
import { useWatchLaterPlaylist } from "../hooks/use-watch-later-playlist";
import { shortsRouteKey, toPublicShortsUrl } from "../lib/shorts-route";
import { toWatchLaterPayload } from "../lib/watch-later-mappers";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { ShareSheet } from "./share-sheet";
import { ShortsActionButton } from "./shorts-action-button";

type Props = {
  stream: VideoStream;
  onOpenComments: () => void;
  onHidden?: () => void;
  className?: string;
  compact?: boolean;
  showComments?: boolean;
};

export function ShortsActions({
  stream,
  onOpenComments,
  onHidden,
  className,
  compact,
  showComments = true,
}: Props) {
  const { isAuthed } = useAuth();
  const { copied, share } = useShareUrl();
  const [shareOpen, setShareOpen] = useState(false);
  const shareAnchorRef = useRef<HTMLButtonElement>(null);
  const { reaction, press, isPending: reactionPending } = useVideoReaction(stream.id);
  const watchLater = useWatchLaterPlaylist();
  const { addVideo } = useBlocked();
  const { findBlockedVideo } = useBlockedFilter();
  const hidden = findBlockedVideo(stream) !== undefined;

  const savedForLater = watchLater.isInWatchLater(stream.id);

  function requireAuth(): boolean {
    if (isAuthed) return true;
    const redirect = `/shorts?v=${encodeURIComponent(shortsRouteKey(stream.id))}`;
    window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`);
    return false;
  }

  function pressThumb(thumb: VideoReaction) {
    if (requireAuth()) void press(thumb);
  }

  async function toggleWatchLater() {
    if (!requireAuth()) return;
    await watchLater.toggle(toWatchLaterPayload(stream));
  }

  // Blocks this short (same as "Block video" on video cards) and moves on. The
  // short in the page URL is pinned in the list, so the feed filter alone
  // would leave it on screen.
  function hideShort() {
    if (!requireAuth() || hidden) return;
    addVideo.mutate({ url: stream.id, global: false }, { onSuccess: () => onHidden?.() });
  }

  return (
    <div className={`pointer-events-auto flex flex-col items-center gap-3 ${className ?? ""}`}>
      <ShortsActionButton
        icon={ThumbsUp}
        label={m.watch_like()}
        active={reaction === "like"}
        disabled={reactionPending}
        compact={compact}
        onClick={() => pressThumb("like")}
      />
      <ShortsActionButton
        icon={ThumbsDown}
        label={m.watch_dislike()}
        active={reaction === "dislike"}
        disabled={reactionPending}
        compact={compact}
        onClick={() => pressThumb("dislike")}
      />
      <ShortsActionButton
        icon={Clock3}
        label={m.portability_category_watch_later()}
        stateLabel={savedForLater ? m.watch_saved_later() : m.watch_save()}
        active={savedForLater}
        disabled={watchLater.isPending}
        compact={compact}
        onClick={() => void toggleWatchLater()}
      />
      {showComments && (
        <ShortsActionButton
          icon={MessageCircle}
          label={m.watch_comments()}
          compact={compact}
          onClick={onOpenComments}
        />
      )}
      <ShortsActionButton
        buttonRef={shareAnchorRef}
        icon={Share2}
        label={m.watch_share()}
        stateLabel={copied ? m.ui_copied() : m.ui_link()}
        compact={compact}
        onClick={() => setShareOpen(true)}
      />
      {isAuthed && (
        <ShortsActionButton
          icon={EyeOff}
          label={m.watch_block_video()}
          active={hidden}
          disabled={addVideo.isPending || hidden}
          compact={compact}
          onClick={hideShort}
        />
      )}
      {shareOpen && (
        <ShareSheet
          anchorEl={shareAnchorRef.current}
          sourceUrl={stream.id}
          typetypeUrl={toPublicShortsUrl(stream.id, window.location.origin)}
          title={stream.title}
          onShare={(url, title) => void share(url, title)}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
